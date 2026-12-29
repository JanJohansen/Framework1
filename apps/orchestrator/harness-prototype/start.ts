/**
 * Serves the page and holds the agent. It can run commands on this computer, so it only listens on the computer itself and only obeys its own page.
 * It uses the Vite and the Vue of the main frame, so that nothing has to be installed for throwaway code.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { createRequire } from "node:module";
import { resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Harness } from "./harness.ts";
import { listModels } from "./model.ts";
import { makePractice, practiceTask } from "./practice.ts";

const port = Number(process.env.F1_PORT || 4310);
const folder = resolvePath(process.argv[2] ?? fileURLToPath(new URL("../../../../agent-practice", import.meta.url)));
makePractice(folder);
let models: string[] = [];
let problem: string | undefined;
try { models = await listModels(); } catch (error) { problem = `The models cannot be reached. ${(error as Error).message}`; }
const harness = new Harness(folder, process.env.MODEL || models[0] || "", models);
harness.facts.problem = problem;

const listeners = new Set<ServerResponse>();
const tell = (what: object) => { for (const listener of listeners) listener.write(`data: ${JSON.stringify(what)}\n\n`); };
harness.onEntry = (entry) => tell({ entry });
harness.onFacts = () => tell({ facts: harness.facts });
const everything = () => ({ entries: harness.entries, facts: harness.facts, task: practiceTask });

const actions: Record<string, (given: any) => void> = {
  send: ({ text }) => { if (typeof text === "string" && text.trim()) harness.send(text.trim()); },
  answer: ({ id, choice, comment }) => harness.answer(id, choice, comment),
  mode: ({ mode }) => { if (["Plan", "Manual", "Accept edits"].includes(mode)) harness.setMode(mode); },
  model: ({ model }) => { if (models.includes(model)) harness.setModel(model); },
  removeAllowed: ({ command }) => harness.removeAllowed(command),
  interrupt: () => harness.interrupt(),
  newSession: () => { harness.newSession(); tell(everything()); },
};

async function answerPage(request: IncomingMessage, response: ServerResponse, next: () => void) {
  if (!request.url?.startsWith("/api/")) return next();
  const { host, origin } = request.headers;
  const own = [`localhost:${port}`, `127.0.0.1:${port}`];
  if (!own.includes(host ?? "") || (origin && origin !== `http://${host}`)) return void response.writeHead(403).end();
  if (request.url === "/api/events" && request.method === "GET") {
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    response.write(`data: ${JSON.stringify(everything())}\n\n`);
    listeners.add(response);
    return void request.on("close", () => listeners.delete(response));
  }
  const action = actions[request.url.slice("/api/".length)];
  // Another page cannot send JSON here without being refused by the browser.
  if (!action || request.method !== "POST" || request.headers["content-type"] !== "application/json") return void response.writeHead(400).end();
  let body = "";
  for await (const piece of request) body += piece;
  try { action(JSON.parse(body)); response.writeHead(204).end(); } catch { response.writeHead(400).end(); }
}

const mainFrame = fileURLToPath(new URL("../../../framework/main-frame/", import.meta.url));
const { resolve } = createRequire(`${mainFrame}package.json`);
const { createServer } = await import(pathToFileURL(resolve("vite")).href);
const { default: vue } = await import(pathToFileURL(resolve("@vitejs/plugin-vue")).href);
const server = await createServer({
  configFile: false,
  root: import.meta.dir,
  cacheDir: `${mainFrame}node_modules/.vite-harness-prototype`,
  plugins: [vue(), { name: "agent", configureServer: ({ middlewares }: any) => { middlewares.use(answerPage); } }],
  resolve: { alias: { vue: `${mainFrame}node_modules/vue/dist/vue.runtime.esm-bundler.js` } },
  server: { host: "127.0.0.1", port, strictPort: true, fs: { allow: ["../../.."] } },
  logLevel: "warn",
});
await server.listen();
console.log(`The agent works in ${folder}. Open http://localhost:${port}/${problem ? `\n${problem}` : ""}`);

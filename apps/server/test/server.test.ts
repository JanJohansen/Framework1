import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { networkInterfaces, tmpdir } from "node:os";
import { connect, type Client } from "@f1/sdk";
import { startServer, type Server } from "../src/server.ts";

const plugins = [{ name: "test", title: "Test plugin", program: `${import.meta.dir}/test-plugin.ts` }];
const endings: (() => unknown)[] = [];

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

async function start(options: Partial<Parameters<typeof startServer>[0]> = {}): Promise<Server> {
  const server = await startServer({ port: 0, plugins: [], ...options });
  endings.push(server.stop);
  return server;
}

async function connectTo(address: string): Promise<Client> {
  const client = await connect({ url: address.replace("http", "ws"), name: "browser-1" });
  endings.push(client.close);
  return client;
}

/** The process that the test plugin runs in, when it has announced its object. */
async function pluginProcess(browser: Client): Promise<number> {
  const id = browser.subscribe("test/process:outputs.id.value");
  while (typeof id.data !== "number") await Bun.sleep(5);
  return id.data;
}

function isRunning(processId: number): boolean {
  try {
    // Signal 0 only asks whether the process is there.
    return process.kill(processId, 0);
  } catch {
    return false;
  }
}

test("each installed plugin runs in a process of its own, and is an object owned by F1", async () => {
  const { address } = await start({ plugins });
  const browser = await connectTo(address);
  const processId = await pluginProcess(browser);
  expect(processId).not.toBe(process.pid);
  expect(isRunning(processId)).toBe(true);
  expect(await browser.get("plugin/test")).toMatchObject({ type: ["plugin@1"], name: "Test plugin", owner: "f1", online: true });
  expect(Object.keys(await browser.get({ type: "plugin@1" }))).toEqual(["plugin/test"]);
});

test("no plugin process is left when F1 stops", async () => {
  const server = await start({ plugins });
  const processId = await pluginProcess(await connectTo(server.address));
  await server.stop();
  expect(isRunning(processId)).toBe(false);
});

test("no plugin process is left when F1 is killed", async () => {
  const killed = Bun.spawn([process.execPath, `${import.meta.dir}/server-to-kill.ts`], { stdout: "pipe", stderr: "inherit" });
  const { value } = await killed.stdout.getReader().read();
  const processId = await pluginProcess(await connectTo(new TextDecoder().decode(value).trim()));
  killed.kill("SIGKILL");
  await killed.exited;
  while (isRunning(processId)) await Bun.sleep(5);
});

test("the page is served from the same address, and nothing else on the computer is", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-page-`);
  endings.push(() => rm(folder, { recursive: true }));
  await Bun.write(`${folder}/page/index.html`, "<p>The page</p>");
  await Bun.write(`${folder}/page/assets/index-1a2b.js`, "start()");
  await Bun.write(`${folder}/secret.txt`, "Not for others");
  const { address } = await start({ pageFolder: `${folder}/page` });

  const page = await fetch(address);
  expect(page.headers.get("content-type")).toContain("text/html");
  expect(await page.text()).toBe("<p>The page</p>");
  const script = await fetch(`${address}/assets/index-1a2b.js`);
  expect(script.headers.get("content-type")).toContain("javascript");
  for (const path of ["missing.js", "../secret.txt", "%2e%2e/secret.txt", "..%5csecret.txt", "..%2fsecret.txt", "assets"]) {
    expect((await fetch(`${address}/${path}`)).status).toBe(404);
  }
});

test("the server can be reached only from its own computer", async () => {
  const { address } = await start();
  expect(new URL(address).hostname).toBe("localhost");
  const others = Object.values(networkInterfaces()).flatMap((addresses) => addresses ?? []).filter(({ internal, family }) => !internal && family === "IPv4");
  // Some networks refuse, and others do not answer at all.
  const attempts = others.map(({ address: host }) => fetch(`http://${host}:${new URL(address).port}`, { signal: AbortSignal.timeout(500) }));
  const results = await Promise.allSettled(attempts);
  expect(results.filter(({ status }) => status === "fulfilled")).toEqual([]);
});

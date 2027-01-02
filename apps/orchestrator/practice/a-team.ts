/**
 * Gives the practice request to the whole team for software, with a real local model, in a new repo that is kept. Only the commands in `practiceCommands` are run. Every other
 * command is answered with no, a question is answered with "Decide it yourself", and what is finished is approved, so nobody needs to be there.
 * Use: bun apps/orchestrator/practice/a-team.ts [simple-harness or pi] [minutes at most] [model, or the loaded one] [three, for changes that do not depend on each other]
 * The address of the models is in `MODEL_ADDRESS`, and their key in `MODEL_KEY`. `AGENTS_AT_ONCE` is how many work at the same time. What happened is written into `story.txt` beside the repo.
 */
import { mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clockText, type LiveObject } from "@f1/sdk";
import { startTestHub } from "@f1/test-hub";
import { until } from "@f1/orchestrator-sdk/testing";
import { startOrchestrator } from "../../../plugins/orchestrator/src/plugin-server/orchestrator.ts";
import type { EntriesFound, LoggedEntry, TaskNote } from "../../../plugins/orchestrator/src/types/own-types.ts";
import { startPiHarness } from "../../../plugins/pi/src/plugin-server/pi-harness.ts";
import { startSimpleHarness } from "../../../plugins/simple-harness/src/plugin-server/simple-harness.ts";
import { practiceAccess, startPracticeModels } from "./models.ts";
import { practiceCommands, practices } from "./word-counter.ts";

const harnesses = { "simple-harness": startSimpleHarness, pi: startPiHarness };
const name = (process.argv[2] ?? "simple-harness") as keyof typeof harnesses;
if (!(name in harnesses)) throw new Error(`There is no harness ${name}`);
const mostTime = Number(process.argv[3] ?? 10) * 60_000;
const place = await realpath(await mkdtemp(join(tmpdir(), "f1-practice-")));
const folder = join(place, "word-counter");
const practice = practices[(process.argv[5] ?? "usual") as keyof typeof practices];
practice.make(folder);

const hub = await startTestHub({ plugins: [name, "orchestrator", "model-providers"], access: practiceAccess });
const providers = await startPracticeModels(hub);
if (process.env.AGENTS_AT_ONCE) await hub.configure("orchestrator/settings", { agentsAtOnce: Number(process.env.AGENTS_AT_ONCE) });
const served = harnesses[name](await hub.connect(name));
const orchestrator = await hub.connect("orchestrator");
const end = await startOrchestrator(orchestrator, { filesFolder: place, url: hub.url });
const person = await hub.connectAdministrator();
const outputs = async (id: string) => Object.fromEntries(Object.entries(((await person.get(id)) as LiveObject).outputs).map(([output, { value }]) => [output, value])) as Record<string, any>;
// It says that it is not set up until it has read its settings.
const lookingFrom = Date.now();
await until(async () => {
  const { usable, problem } = await outputs(`${name}/type`);
  if (!usable && Date.now() - lookingFrom > 20_000) throw new Error(problem);
  return usable === true;
});

const project = (await person.call("orchestrator/projects:calls.create", { name: "Word counter", folder })) as string;
await person.call(`${project}:calls.save`, { name: "Word counter", allowedCommands: practiceCommands, ownFolders: true });
const [definition] = (await person.call("orchestrator/team-definitions:calls.makeUsual", { harness: name, models: process.argv.slice(4, 5) })) as [string];
const team = (await person.call("orchestrator/teams:calls.create", { name: "Practice team", definition, project })) as string;
const began = Date.now();
const request = (await person.call(`${team}:calls.request`, { text: practice.request })) as string;

/** What was asked and how it was answered. */
const story: string[] = [];
const answered = new Set<string>();
/** How often something that has stopped is told to go on. */
let goOns = 3;
async function answerAll() {
  for (const id of Object.keys(await person.get({ type: "orchestrator.question@1", online: true }))) {
    const { text, detail, choices, asked: at } = await outputs(id);
    // A task can be asked about again later.
    if (answered.has(`${id} ${at}`)) continue;
    answered.add(`${id} ${at}`);
    const values = (choices as { value: string }[]).map(({ value }) => value);
    const [choice, comment] = values.includes("approve") ? ["approve"] : values.includes("answer") ? ["answer", "Decide it yourself."] : values.includes("no") ? ["no", "Nobody is here to look at it."] : ["go-on", "Go on if you can."];
    if (choice === "go-on" && goOns-- === 0) throw new Error(`It has stopped too often. ${text}`);
    story.push(`${choice}: ${text} ${detail ?? ""}`.trim());
    await person.call(`${id}:calls.answer`, { choice, ...(comment && { comment }) });
  }
}
const isFinished = async () => (await outputs(request)).state === "finished";
while (!(await isFinished()) && Date.now() - began < mostTime) {
  if (await answerAll().then(() => goOns < 0, (error: Error) => (story.push(`It could not be answered: ${error.message}`), goOns < 0))) break;
  await Bun.sleep(500);
}

const seconds = Math.round((Date.now() - began) / 1000);
const entries: LoggedEntry[] = [];
for (let hasEarlier = true; hasEarlier; ) {
  const found = (await person.call("orchestrator/log:calls.read", { limit: 500, ...(entries[0] && { before: entries[0].position }) })) as EntriesFound;
  entries.unshift(...found.entries);
  hasEarlier = found.hasEarlier;
}
const names = new Map<string, string>();
for (const id of Object.keys(await person.get({ type: "orchestrator.member@1" }))) names.set(id, ((await person.get(id)) as LiveObject).name ?? id);
const whole = ({ type, text, title, tool, request, question }: LoggedEntry) =>
  type === "tool" ? `${tool!.name} ${JSON.stringify(tool!.arguments)}\n→ ${tool!.failed ? "FAILED " : ""}${tool!.result}` : type === "request" ? `${request!.tokensIn} in, ${request!.tokensOut} out${request!.error ? ` ${request!.error}` : ""}\n${request!.thoughts ?? ""}` : (question?.detail ?? text ?? title);
await writeFile(join(place, "story.txt"), entries.map((entry) => `--- ${clockText(entry.start)} ${names.get(entry.agent)} ${entry.task ?? ""} ${entry.type} ${entry.from ?? ""} ${entry.end ? ((entry.end - entry.start) / 1000).toFixed(1) : "?"} s\n${whole(entry)}`).join("\n\n"));

function together(requests: readonly LoggedEntry[]): number {
  const moments = requests.flatMap(({ start, end = start }) => [[start, 1], [end, -1]] as const).sort((first, second) => first[0] - second[0] || first[1] - second[1]);
  let [open, last, total] = [0, 0, 0];
  for (const [at, change] of moments) {
    if (open > 1) total += at - last;
    open += change;
    last = at;
  }
  return Math.round(total / 1000);
}

const tasks = await Promise.all(Object.keys(await person.get({ type: "orchestrator.task@1" })).map(async (id) => {
  const { column, tokensUsed, returns, notes, hold } = await outputs(id);
  return { title: ((await person.get(id)) as LiveObject).name, column, tokensUsed, returns, ...(hold && { hold }), notes: (notes as TaskNote[]).map(({ from, isBack, text }) => `${from}${isBack ? " sent it back" : ""}: ${text}`) };
}));
console.dir({
  harness: name,
  finished: await isFinished(),
  seconds,
  tokens: (await outputs("orchestrator/usage")).tokens,
  requests: entries.filter(({ type }) => type === "request").length,
  // How long at least two asked the model at the same time.
  secondsTogether: together(entries.filter(({ type }) => type === "request")),
  tools: Object.fromEntries(Map.groupBy(entries.filter(({ tool }) => tool), ({ tool }) => tool!.name).entries().map(([tool, uses]) => [tool, uses.length])),
  asked: story,
  tasks,
  // Before everything is approved, the repo has not all of it.
  ...practice.judge(folder),
  place,
}, { depth: 5 });
orchestrator.close();
end();
await served.stop();
await providers.stop();
await hub.stop();
process.exit(0);

/**
 * Gives the practice task to one agent in a harness, with a real local model, in a new folder that is kept. Only the commands in `practiceCommands` are run, and
 * every question is answered with no. Use: bun apps/orchestrator/practice/one-agent.ts [simple-harness or pi] [models in order]
 * The address of the models is in `MODEL_ADDRESS`, and their key in `MODEL_KEY`.
 */
import { mkdtemp, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startTestHub } from "@f1/test-hub";
import type { Entry } from "@f1/orchestrator-sdk";
import { until } from "@f1/orchestrator-sdk/testing";
import { startPiHarness } from "../../../plugins/pi/src/plugin-server/pi-harness.ts";
import { startSimpleHarness } from "../../../plugins/simple-harness/src/plugin-server/simple-harness.ts";
import { practiceAccess, startPracticeModels } from "./models.ts";
import { judgeWordCounter, makeWordCounter, practiceCommands, practiceRequest } from "./word-counter.ts";

const harnesses = { "simple-harness": startSimpleHarness, pi: startPiHarness };
const name = (process.argv[2] ?? "simple-harness") as keyof typeof harnesses;
if (!(name in harnesses)) throw new Error(`There is no harness ${name}`);
const folder = join(await realpath(await mkdtemp(join(tmpdir(), "f1-practice-"))), "word-counter");
makeWordCounter(folder);
const hub = await startTestHub({ plugins: [name, "orchestrator", "model-providers"], access: practiceAccess });
const providers = await startPracticeModels(hub);
const served = harnesses[name](await hub.connect(name));
const orchestrator = await hub.connect("orchestrator");
const type = orchestrator.subscribe(`${name}/type:outputs`);
await until(() => JSON.stringify(type.data ?? "").match(/"usable":\{"value":true|"problem"/) !== null);
const agent = (await orchestrator.call(`${name}/type:calls.create`, { key: "developer-1", name: "Developer 1", models: process.argv.slice(3), mode: "Accept edits" })) as string;
const entries = new Map<string, Entry>();
const told = orchestrator.subscribe(`${agent}:outputs.entry`) as unknown as { onEvent(listener: (event: { data: unknown }) => void): void };
told.onEvent(({ data }) => {
  const entry = data as Entry;
  entries.set(entry.id, entry);
  if (entry.question && entry.end === undefined) void orchestrator.call(`${agent}:calls.answer`, { question: entry.id, choice: "no", comment: "Nobody is here to look at it." });
});
const instructions = "You are Developer 1, a careful software developer. You work on the project in your folder. Look at files before you change them, and run the tests after a change. Do only what you are asked for. Never say that something works unless you have seen it. When you are done, say shortly what you did and how you know that it works.";
const began = Date.now();
await orchestrator.call(`${agent}:calls.startSession`, { start: { session: "practice", folder, instructions, text: practiceRequest, allowedCommands: practiceCommands, tools: [] } });
const status = orchestrator.subscribe(`${agent}:outputs.status.value`);
const isDone = () => status.data === "free" && [...entries.values()].some(({ type, from }) => type === "request" || from === "harness");
await Promise.race([until(isDone), Bun.sleep(90_000)]);
const all = [...entries.values()];
// What is not known has no value, such as the model when none answered.
const { outputs } = (await orchestrator.get(agent)) as { outputs: Record<string, { value?: unknown }> };
console.log({
  harness: name,
  finished: isDone(),
  seconds: (Date.now() - began) / 1000,
  model: outputs.model?.value,
  tokens: outputs.tokensUsed?.value,
  ...Object.fromEntries((["request", "tool", "question"] as const).map((type) => [`${type}s`, all.filter((entry) => entry.type === type).length])),
  refused: all.filter(({ question }) => question).map(({ question }) => question!.detail.split("\n")[0]),
  problems: all.filter(({ from }) => from === "harness").map(({ text }) => text),
  ...judgeWordCounter(folder),
  folder,
});
await served.stop();
await providers.stop();
await hub.stop();
process.exit(0);

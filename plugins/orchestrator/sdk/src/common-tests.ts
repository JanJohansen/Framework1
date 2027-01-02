import { announceMadeUpProxy, madeUpKey, startMadeUpModel, type MadeUpModel } from "@f1/model-providers-sdk/testing";
import type { Client, OutputEvent } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, realpath, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { AgentTool, Entry, Mode, ToolAnswer } from "./entries.ts";
import type { ServedHarness } from "./harness.ts";

/** How a test starts a harness plugin, which then uses the made-up model. */
export interface HarnessToTest {
  /** The name of the plugin. */
  readonly name: string;
  serve(f1: Client): ServedHarness;
}

/** What a test has: a harness with one agent, whose model does what the test says. */
export interface TriedHarness {
  readonly hub: TestHub;
  /** As the orchestrator, which alone may control agents. */
  readonly orchestrator: Client;
  readonly model: MadeUpModel;
  /** As when the plugin Model providers has started again: the models are at another address, with the same made-up model behind it. */
  moveModels(address: string): void;
  /** An empty folder that the agent works in. */
  readonly folder: string;
  readonly agent: string;
  /** All that has been told, in order. An entry that begins and ends is there twice. */
  readonly told: readonly Entry[];
  /** What F1 answers when the agent uses one of its tools. */
  answerTools(answer: (tool: string, given: Record<string, unknown>) => ToolAnswer | Promise<ToolAnswer>): void;
  start(text: string, more?: { allowedCommands?: string[]; tools?: AgentTool[]; mode?: Mode; mostRequests?: number }): Promise<void>;
  call(name: string, given?: Record<string, unknown>): Promise<unknown>;
  /** Until an output of the agent has the value. */
  untilOutput(name: string, value: unknown): Promise<void>;
  output(name: string): Promise<unknown>;
  stop(): Promise<void>;
}

/** Waits for a condition, without a limit in time. */
export async function until(isSo: () => boolean | Promise<boolean>): Promise<void> {
  while (!(await isSo())) await Bun.sleep(2);
}

export async function tryHarness({ name, serve }: HarnessToTest): Promise<TriedHarness> {
  const hub = await startTestHub({ plugins: [name, "orchestrator", "model-providers"] });
  const model = startMadeUpModel();
  const folder = await realpath(await mkdtemp(`${tmpdir()}/f1-agent-`));
  const plugin = await hub.connect(name);
  const orchestrator = await hub.connect("orchestrator");
  let answer: (tool: string, given: Record<string, unknown>) => ToolAnswer | Promise<ToolAnswer> = () => ({ text: "Done" });
  orchestrator.announce("agent-tools", { type: ["agent-tools@1"], onCall: { use: ({ tool, given }: { tool: string; given: Record<string, unknown> }) => answer(tool, given) } });
  const proxy = announceMadeUpProxy(await hub.connect("model-providers"), model.address, [name]);
  const served = serve(plugin);
  const type = `${name}/type`;
  const usable = orchestrator.subscribe(`${type}:outputs.usable.value`);
  await until(() => usable.data === true);
  const agent = (await orchestrator.call(`${type}:calls.create`, { key: "developer-1", name: "Developer 1", models: ["made-up/model"], mode: "Manual" })) as string;
  const told: Entry[] = [];
  const entries = orchestrator.subscribe(`${agent}:outputs.entry`) as unknown as { onEvent(listener: (event: OutputEvent) => void): void };
  entries.onEvent(({ data }) => told.push(data as Entry));
  let sessions = 0;
  const call = (called: string, given?: Record<string, unknown>) => orchestrator.call(`${agent}:calls.${called}`, given);
  const output = async (wanted: string) => ((await orchestrator.get(agent)) as { outputs: Record<string, { value?: unknown }> }).outputs[wanted]?.value;
  return {
    hub, orchestrator, model, folder, agent, told, call, output,
    moveModels: proxy.restartAt,
    answerTools: (next) => void (answer = next),
    async start(text, { allowedCommands = [], tools = [], mode, mostRequests = 40 } = {}) {
      if (mode) await call("setMode", { mode });
      await call("startSession", { start: { session: `session-${++sessions}`, folder, instructions: "You are Developer 1.", text, allowedCommands, tools, mostRequests } });
    },
    untilOutput: (wanted, value) => until(async () => Bun.deepEquals(await output(wanted), value)),
    async stop() {
      await served.stop();
      await hub.stop();
      await model.stop();
      await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
    },
  };
}

const isRunning = (id: number) => {
  try {
    process.kill(id, 0);
    return true;
  } catch {
    return false;
  }
};

/** What every harness must do, whatever it is. A harness plugin calls this in a test file of its own. */
export function testHarness(harness: HarnessToTest): void {
  let tried: TriedHarness;
  beforeEach(async () => void (tried = await tryHarness(harness)));
  afterEach(() => tried.stop());
  const { name } = harness;

  test(`${name}: an agent answers, and tells about the message, the request and the answer`, async () => {
    tried.model.answerWith(({ last }) => ({ says: `You said: ${last}` }));
    await tried.start("Hello there");
    await until(() => tried.told.some(({ from, end }) => from === "agent" && end !== undefined));
    await tried.untilOutput("status", "free");
    const finished = tried.told.filter(({ end }) => end !== undefined);
    expect(finished.find(({ from }) => from === "person")?.text).toContain("Hello there");
    expect(finished.find(({ from }) => from === "agent")?.text).toContain("You said:");
    expect(finished.some(({ type, request }) => type === "request" && request!.model.includes("made-up"))).toBe(true);
    expect(await tried.output("session")).toBe("session-1");
  });

  test(`${name}: it asks with the temporary key, and with the new connection when the plugin Model providers has started again, also in a session`, async () => {
    await tried.start("Hello");
    await until(() => tried.told.some(({ from, end }) => from === "agent" && end !== undefined));
    await tried.untilOutput("status", "free");
    expect(new Set(tried.model.keys)).toEqual(new Set([`Bearer ${madeUpKey}`]));
    const next = startMadeUpModel(() => ({ says: "From the new one" }));
    try {
      const before = next.keys.length;
      tried.moveModels(next.address);
      // The harness plugin and the program of the agent both ask there which models there are.
      await until(() => next.keys.length >= before + 2);
      await tried.call("send", { text: "And now?" });
      await until(() => tried.told.some(({ text }) => text === "From the new one"));
      await tried.untilOutput("status", "free");
      expect(tried.model.asked).toHaveLength(1);
      expect(JSON.stringify(next.asked[0]!.messages)).toContain("Hello");
    } finally {
      await next.stop();
    }
  });

  test(`${name}: a tool of F1 is carried out by the orchestrator, and the model gets the answer`, async () => {
    const used: unknown[] = [];
    tried.answerTools((tool, given) => (used.push({ tool, given }), { text: "The colleague is Tester 1" }));
    tried.model.answerWith(({ last }) => (last.includes("Tester 1") ? { says: "I found Tester 1" } : { uses: [{ tool: "list_colleagues", given: { who: "all" } }] }));
    await tried.start("Who is there?", { tools: [{ name: "list_colleagues", description: "Those that you can reach", parameters: { type: "object", properties: { who: { type: "string" } } } }] });
    await until(() => tried.told.some(({ text }) => text === "I found Tester 1"));
    expect(used).toEqual([{ tool: "list_colleagues", given: { who: "all" } }]);
    expect(tried.told.findLast(({ type }) => type === "tool")?.tool).toMatchObject({ name: "list_colleagues", arguments: { who: "all" }, result: "The colleague is Tester 1" });
  });

  test(`${name}: it goes on with the conversation when it is sent something more`, async () => {
    tried.model.answerWith(({ last }) => ({ says: `Heard ${last}` }));
    await tried.start("one");
    await until(() => tried.told.some(({ text }) => text?.startsWith("Heard") ?? false));
    await tried.untilOutput("status", "free");
    await tried.call("send", { text: "two" });
    await until(() => tried.model.asked.length === 2);
    const conversation = JSON.stringify(tried.model.asked[1]!.messages);
    expect(conversation).toContain("one");
    expect(conversation).toContain("two");
    await tried.untilOutput("status", "free");
  });

  test(`${name}: it is working as soon as it has been sent something`, async () => {
    await tried.start("one");
    await until(() => tried.told.some(({ from }) => from === "agent"));
    await tried.untilOutput("status", "free");
    const never = Promise.withResolvers<{ says: string }>();
    tried.model.answerWith(() => never.promise);
    await tried.call("send", { text: "two" });
    expect(await tried.output("status")).toBe("working");
    never.resolve({ says: "Fine." });
    await tried.untilOutput("status", "free");
  });

  test(`${name}: it says why it stopped when no model answers, until it works again`, async () => {
    tried.model.answerWith(() => ({ refusal: 400, says: "The model is not loaded" }));
    await tried.start("Hello");
    await until(async () => String(await tried.output("problem")).includes("The model is not loaded"));
    await tried.untilOutput("status", "free");
    tried.model.answerWith(() => ({ says: "Here I am" }));
    await tried.call("send", { text: "Try again" });
    expect(await tried.output("problem")).toBeUndefined();
    await until(() => tried.told.some(({ text }) => text === "Here I am"));
    await tried.untilOutput("status", "free");
    expect(await tried.output("problem")).toBeUndefined();
  });

  test(`${name}: it stops after as many requests for one message as it may make, and goes on when it is told something`, async () => {
    tried.model.answerWith(() => ({ uses: [{ tool: "list_colleagues", given: {} }] }));
    await tried.start("Go on for ever", { mostRequests: 2, tools: [{ name: "list_colleagues", description: "Those that you can reach", parameters: { type: "object", properties: {} } }] });
    await until(async () => String(await tried.output("problem")).includes("It has made 2 requests to the model"));
    await tried.untilOutput("status", "free");
    expect(tried.model.asked).toHaveLength(2);
    tried.model.answerWith(() => ({ says: "Finished" }));
    await tried.call("send", { text: "Finish it" });
    await until(() => tried.told.some(({ text }) => text === "Finished"));
    await tried.untilOutput("status", "free");
  });

  test(`${name}: it can be interrupted, and then goes on`, async () => {
    const never = Promise.withResolvers<{ says: string }>();
    tried.model.answerWith(() => never.promise);
    await tried.start("Take your time");
    await until(() => tried.model.asked.length === 1);
    await tried.call("interrupt");
    await tried.untilOutput("status", "free");
    tried.model.answerWith(() => ({ says: "Here again" }));
    await tried.call("send", { text: "And now?" });
    await until(() => tried.told.some(({ text }) => text === "Here again"));
    never.resolve({ says: "" });
  });

  test(`${name}: it stays interrupted when a message was waiting, and reads that one when it is told something`, async () => {
    const never = Promise.withResolvers<{ says: string }>();
    tried.model.answerWith(() => never.promise);
    await tried.start("one");
    await until(() => tried.model.asked.length === 1);
    await tried.call("send", { text: "two" });
    tried.model.answerWith(() => ({ says: "Read" }));
    await tried.call("interrupt");
    await tried.untilOutput("status", "free");
    expect(tried.model.asked).toHaveLength(1);
    await tried.call("send", { text: "three" });
    await until(() => tried.model.asked.some(({ messages }) => ["two", "three"].every((text) => JSON.stringify(messages).includes(text))));
    await tried.untilOutput("status", "free");
    never.resolve({ says: "" });
  });

  test(`${name}: a new session forgets the one before`, async () => {
    await tried.start("The secret word is pineapple");
    await until(() => tried.model.asked.length === 1);
    await tried.untilOutput("status", "free");
    await tried.call("stop");
    await tried.start("What was it?");
    await until(() => tried.model.asked.length === 2);
    expect(JSON.stringify(tried.model.asked[1]!.messages)).not.toContain("pineapple");
    await tried.untilOutput("status", "free");
  });

  test(`${name}: the entries of the session can be asked for again`, async () => {
    await tried.start("Hello");
    await until(() => tried.told.some(({ from }) => from === "agent"));
    await tried.untilOutput("status", "free");
    const all = ((await tried.call("entriesAfter", { number: 0 })) as { entries: (Entry & { number: number })[] }).entries;
    expect(all.every(({ end }) => end !== undefined)).toBe(true);
    expect(new Set(all.map(({ id }) => id))).toEqual(new Set(tried.told.map(({ id }) => id)));
    const last = Math.max(...all.map(({ number }) => number));
    expect(((await tried.call("entriesAfter", { number: last })) as { entries: Entry[] }).entries).toEqual([]);
  });

  test(`${name}: an agent that is free does not hold on to its folder, which is removed when its task is merged`, async () => {
    await tried.start("Hello");
    await tried.untilOutput("status", "free");
    // Windows refuses it while a program has the folder as its own place.
    await rename(tried.folder, `${tried.folder}-moved`);
    await rename(`${tried.folder}-moved`, tried.folder);
  });

  test(`${name}: only the orchestrator controls an agent`, async () => {
    const other = await tried.hub.connect("browser-1");
    await expect(other.call(`${tried.agent}:calls.setMode`, { mode: "Accept edits" })).rejects.toThrow("Only the orchestrator");
    await expect(other.call(`${tried.agent}:calls.startSession`, { start: {} })).rejects.toThrow("Only the orchestrator");
    await expect(other.call(`${tried.agent}:calls.entriesAfter`, { number: 0 })).rejects.toThrow("Only the orchestrator");
    await expect(other.call(`${name}/type:calls.create`, { key: "mine", name: "Mine", models: [], mode: "Manual" })).rejects.toThrow("Only the orchestrator");
    expect(await tried.output("mode")).toBe("Manual");
  });

  test(`${name}: a program that crashes is told about, does not disturb another agent, and can be started again`, async () => {
    const instance = `${name}/harness/developer-1`;
    const idOf = async (id: string) => ((await tried.orchestrator.get(id)) as { outputs: { processId: { value: number } } }).outputs.processId.value;
    const second = (await tried.orchestrator.call(`${name}/type:calls.create`, { key: "tester-1", name: "Tester 1", models: ["made-up/model"], mode: "Manual" })) as string;
    process.kill(await idOf(instance), "SIGKILL");
    await tried.untilOutput("status", "stopped");
    const problem = tried.orchestrator.subscribe(`${instance}:outputs.problem.value`);
    await until(() => typeof problem.data === "string" && problem.data.includes("has stopped"));
    expect(await tried.orchestrator.get(`${second}:outputs.status.value`)).toBe("free");
    await expect(tried.call("send", { text: "Are you there?" })).rejects.toThrow("does not run");
    await tried.start("Before").catch(() => {});
    await tried.orchestrator.call(`${instance}:calls.restart`);
    await tried.untilOutput("status", "free");
    // The new program knows nothing about a session.
    expect(await tried.output("session")).toBeUndefined();
    await tried.start("Hello again");
    await until(() => tried.told.some(({ from }) => from === "agent"));
  });

  test(`${name}: no program is left when the harness ends`, async () => {
    const instance = `${name}/harness/developer-1`;
    const id = ((await tried.orchestrator.get(instance)) as { outputs: { processId: { value: number } } }).outputs.processId.value;
    expect(isRunning(id)).toBe(true);
    await tried.orchestrator.call(`${instance}:calls.end`);
    expect(isRunning(id)).toBe(false);
    await expect(tried.orchestrator.get(tried.agent)).rejects.toThrow();
  });
}

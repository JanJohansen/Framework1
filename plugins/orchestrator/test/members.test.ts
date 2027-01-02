import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { until } from "@f1/orchestrator-sdk/testing";
import { startOrchestrator } from "../src/plugin-server/orchestrator.ts";
import { startMadeUpHarness, type MadeUpHarness } from "./made-up-harness.ts";

let hub: TestHub;
let folder: string;
let harness: MadeUpHarness;
let harnessClient: Client;
let orchestrator: Client | undefined;
let administrator: Client;
let stop: (() => void) | undefined;

beforeEach(async () => {
  folder = await realpath(await mkdtemp(`${tmpdir()}/f1-members-`));
  hub = await startTestHub({ plugins: ["orchestrator", "made-up"], times: { offlineAfter: 10 } });
  await startHarness();
  await start();
  administrator = await hub.connectAdministrator();
});
afterEach(async () => {
  end();
  await hub.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});

async function startHarness() {
  harnessClient = await hub.connect("made-up");
  harness = startMadeUpHarness(harnessClient);
}
async function start() {
  orchestrator = await hub.connect("orchestrator");
  stop = await startOrchestrator(orchestrator, { filesFolder: folder, url: hub.url });
}
function end() {
  stop?.();
  orchestrator?.close();
  stop = orchestrator = undefined;
}

const developer = { name: "Developer", role: "a developer", canDo: "Writes TypeScript", instructions: "Test what you change.", harness: "made-up", models: [], mode: "Accept edits" };
const define = (changes: object = {}) => administrator.call("orchestrator/definitions:calls.create", { ...developer, ...changes }) as Promise<string>;
const outputsOf = async (id: string) => Object.fromEntries(Object.entries(((await administrator.get(id)) as LiveObject).outputs).map(([name, output]) => [name, output.value])) as Record<string, any>;
const untilOutput = (id: string, name: string, value: unknown) => until(async () => Bun.deepEquals((await outputsOf(id))[name], value));
async function makeAgent(definition?: string, name = "Developer 1"): Promise<string> {
  const id = (await administrator.call("orchestrator/members:calls.create", { name, definition: definition ?? (await define()), folder })) as string;
  await untilOutput(id, "agent", `made-up/agent/${id.split("/")[1]}`);
  return id;
}

test("an agent without a given folder gets one of its own, which goes with it when it is empty", async () => {
  const make = async (name: string) => (await administrator.call("orchestrator/members:calls.create", { name, definition: await define({ name }) })) as string;
  const [house, writer] = [await make("House agent"), await make("Writer")];
  expect((await outputsOf(house)).folder).toBe(join(folder, "agents", "member-1"));
  expect(readdirSync(join(folder, "agents")).sort()).toEqual(["member-1", "member-2"]);
  writeFileSync(join(folder, "agents", "member-2", "notes.txt"), "Milk");
  for (const id of [house, writer]) await administrator.call(`${id}:calls.remove`);
  await until(() => !existsSync(join(folder, "agents", "member-1")));
  expect(readdirSync(join(folder, "agents", "member-2"))).toEqual(["notes.txt"]);
});

test("the own folder of an agent is made again when it is gone, such as after a backup has been put back", async () => {
  const id = (await administrator.call("orchestrator/members:calls.create", { name: "House agent", definition: await define() })) as string;
  end();
  rmSync(join(folder, "agents"), { recursive: true });
  await start();
  expect(existsSync((await outputsOf(id)).folder)).toBe(true);
});

test("an agent is made from its definition by the harness", async () => {
  const id = await makeAgent();
  expect(harness.given("create")).toEqual([{ key: "member-1", name: "Developer 1", models: [], mode: "Accept edits" }]);
  expect(await outputsOf(id)).toMatchObject({ folder, mode: "Accept edits", allowedCommands: [], agent: "made-up/agent/member-1" });
});

test("the first message begins a session with the instructions, and the next goes on with it", async () => {
  const id = await makeAgent();
  await administrator.call(`${id}:calls.send`, { text: "Fix the bug" });
  const [begun] = harness.given("startSession");
  expect(begun).toMatchObject({ folder, text: "Fix the bug", allowedCommands: [], tools: [] });
  expect(begun!.instructions).toContain("You are Developer 1, a developer.");
  expect(begun!.instructions).toContain("Test what you change.");
  await untilOutput(id, "session", begun!.session);
  await until(async () => (await outputsOf("made-up/agent/member-1")).session === begun!.session);
  await administrator.call(`${id}:calls.send`, { text: "And the other one" });
  expect(harness.given("send")).toEqual([{ key: "member-1", text: "And the other one" }]);
  await administrator.call(`${id}:calls.stop`);
  await administrator.call(`${id}:calls.send`, { text: "Something else" });
  expect(harness.given("startSession")).toHaveLength(2);
});

test("only an administrator controls agents", async () => {
  const id = await makeAgent();
  const browser = await hub.connect("browser-1");
  for (const [address, given] of [[`${id}:calls.send`, { text: "Hello" }], [`${id}:calls.setMode`, { mode: "Plan" }], ["orchestrator/members:calls.create", { name: "Mine", definition: "x", folder }], ["orchestrator/definitions:calls.create", developer]] as const) {
    await expect(browser.call(address, given)).rejects.toThrow("needs the access level Change");
  }
  expect(harness.given("startSession")).toEqual([]);
});

test("a question is an object and a notification until it is answered", async () => {
  const id = await makeAgent();
  harness.ask("member-1", { id: "Ab12" });
  const question = "orchestrator/question-member-1-ab12";
  const open = administrator.subscribe({ type: "orchestrator.question@1" });
  await until(() => question in open.data);
  expect(await outputsOf(question)).toMatchObject({ detail: "bun run build", entry: "Ab12", choices: [{ value: "yes" }, { value: "always" }, { value: "no", hasComment: true }] });
  const shown = async () => JSON.stringify(await Promise.all(Object.keys(await administrator.get({ type: "notification@1" })).map((id) => administrator.get(id))));
  await until(async () => (await shown()).includes("Developer 1 asks"));
  expect(await shown()).toContain("#/orchestrator/agents/member-1");

  await expect(administrator.call(`${question}:calls.answer`, { choice: "perhaps" })).rejects.toThrow("must be one of");
  await expect((await hub.connect("browser-1")).call(`${question}:calls.answer`, { choice: "yes" })).rejects.toThrow("needs the access level Change");
  await administrator.call(`${question}:calls.answer`, { choice: "no", comment: " Use the tests " });
  expect(harness.given("answer")).toEqual([{ key: "member-1", question: "Ab12", choice: "no", comment: "Use the tests" }]);
  await until(() => !(question in open.data));
  expect(id).toBe("orchestrator/member-1");
});

test("a question goes away when the agent does not wait any more", async () => {
  await makeAgent();
  const open = administrator.subscribe({ type: "orchestrator.question@1" });
  harness.ask("member-1", { id: "q1" });
  await until(() => Object.keys(open.data).length === 1);
  harness.set("member-1", { question: null, status: "free" });
  await until(() => Object.keys(open.data).length === 0);
});

test("the mode, the models and the allowed commands can be changed, and last", async () => {
  const id = await makeAgent();
  await administrator.call(`${id}:calls.setMode`, { mode: "Plan" });
  await administrator.call(`${id}:calls.setModels`, { models: ["made-up/model"] });
  await administrator.call(`${id}:calls.setAllowedCommands`, { commands: ["bun test", " bun test ", ""] });
  expect(harness.asked.slice(1).map(({ call }) => call)).toEqual(["setMode", "setModels", "setAllowedCommands"]);
  await administrator.call(`${id}:calls.send`, { text: "Hello" });
  expect(harness.given("startSession")[0]!.allowedCommands).toEqual(["bun test"]);
  // As when a question is answered with "Always allow this".
  harness.set("member-1", { allowedCommands: ["bun test", "bun run build"] });
  await untilOutput(id, "allowedCommands", ["bun test", "bun run build"]);
  end();
  await start();
  expect(await outputsOf(id)).toMatchObject({ mode: "Plan", models: ["made-up/model"], allowedCommands: ["bun test", "bun run build"] });
});

test("an agent that runs is found again when the orchestrator is started again", async () => {
  const id = await makeAgent();
  await administrator.call(`${id}:calls.send`, { text: "Hello" });
  end();
  await start();
  await untilOutput(id, "agent", "made-up/agent/member-1");
  expect(harness.given("create")).toHaveLength(1);
  await administrator.call(`${id}:calls.send`, { text: "Go on" });
  expect(harness.given("send")).toHaveLength(1);
});

test("an agent is made again when its harness is started again, and begins a new session", async () => {
  const id = await makeAgent();
  await administrator.call(`${id}:calls.send`, { text: "Hello" });
  harnessClient.close();
  await until(async () => (await outputsOf(id)).agent === undefined);
  expect((await outputsOf(id)).problem).toContain("is not there");
  await expect(administrator.call(`${id}:calls.send`, { text: "Are you there?" })).rejects.toThrow("does not run");
  await startHarness();
  await untilOutput(id, "agent", "made-up/agent/member-1");
  expect((await outputsOf(id)).problem).toBeUndefined();
  await administrator.call(`${id}:calls.send`, { text: "Hello again" });
  expect(harness.given("startSession")).toMatchObject([{ text: "Hello again" }]);
});

test("an agent that is removed ends, and its number is not used again", async () => {
  const id = await makeAgent();
  await administrator.call(`${id}:calls.remove`);
  await until(() => harness.keys().length === 0);
  expect(await makeAgent(undefined, "Developer 2")).toBe("orchestrator/member-2");
});

test("a definition that is changed changes its agents, but not what was chosen for one of them", async () => {
  const definition = await define();
  const [first, second] = [await makeAgent(definition), await makeAgent(definition, "Developer 2")];
  await administrator.call(`${second}:calls.setMode`, { mode: "Plan" });
  await administrator.call(`${definition}:calls.save`, { ...developer, mode: "Manual", instructions: "Be brief." });
  await untilOutput(first, "mode", "Manual");
  expect((await outputsOf(second)).mode).toBe("Plan");
  await administrator.call(`${first}:calls.send`, { text: "Hello" });
  expect(harness.given("startSession")[0]!.instructions).toContain("Be brief.");
  await expect(administrator.call(`${definition}:calls.remove`)).rejects.toThrow("used by Developer 1, Developer 2");
});

test("a definition is there after a restart, and can be removed when nobody uses it", async () => {
  const definition = await define();
  end();
  await start();
  expect((await administrator.get(definition)) as LiveObject).toMatchObject({ name: "Developer", outputs: { canDo: { value: "Writes TypeScript" } } });
  await administrator.call(`${definition}:calls.remove`);
  await expect(administrator.get(definition)).rejects.toThrow();
});

test("an agent gets no folder that is not there, and no whole disk", async () => {
  const definition = await define();
  const make = (folder: string) => administrator.call("orchestrator/members:calls.create", { name: "One", definition, folder });
  await expect(make(`${folder}/nowhere`)).rejects.toThrow("no folder");
  await expect(make(process.platform === "win32" ? "C:\\" : "/")).rejects.toThrow("whole disk");
  await expect(make("src")).rejects.toThrow("whole path");
});

const answersOf = (id: string) => {
  const heard: unknown[] = [];
  const answered = administrator.subscribe(`${id}:outputs.answered`) as unknown as { ready: Promise<unknown>; onEvent(listener: (event: { data?: unknown }) => void): void };
  answered.onEvent(({ data }) => heard.push(data));
  return { heard, ready: answered.ready };
};
const message = (from: "person" | "agent", text: string) => ({ id: `${from}-${text}`, type: "message", from, title: text, text, start: 1, end: 1 }) as const;

test("the status of an agent is on the agent itself, whichever harness it has", async () => {
  const id = await makeAgent();
  await untilOutput(id, "status", "free");
  await administrator.call(`${id}:calls.send`, { text: "Hello" });
  await untilOutput(id, "status", "working");
  harness.ask("member-1", { id: "q1" });
  await untilOutput(id, "status", "waiting");
  harnessClient.close();
  await untilOutput(id, "status", "stopped");
});

test("each answer is an event with all of its text, and what is said before a tool is used is not one", async () => {
  const id = await makeAgent();
  const { heard, ready } = answersOf(id);
  await ready;
  await administrator.call(`${id}:calls.send`, { text: "How warm is it?" });
  const { session } = harness.given("startSession")[0] as { session: string };
  harness.tell("member-1", message("person", "How warm is it?"), session);
  harness.tell("member-1", message("agent", "I will look."), session);
  harness.tell("member-1", { id: "t1", type: "tool", title: "read", start: 2, end: 2, tool: { name: "read", arguments: {} } }, session);
  harness.says("member-1", "It is 21 degrees.\n\nThat is usual.");
  await until(() => heard.length > 0);
  // Two that come while it works: each gets its own answer.
  await administrator.call(`${id}:calls.send`, { text: "one" });
  harness.tell("member-1", message("person", "one"), session);
  harness.tell("member-1", message("agent", "First"), session);
  harness.tell("member-1", message("person", "two"), session);
  await until(() => heard.length > 1);
  harness.says("member-1", "Second");
  await until(() => heard.length > 2);
  harness.set("member-1", { status: "working" });
  harness.set("member-1", { status: "free" });
  await untilOutput(id, "status", "free");
  expect(heard).toEqual(["It is 21 degrees.\n\nThat is usual.", "First", "Second"]);
});

test("an answer is not given again when the orchestrator has been started again", async () => {
  const id = await makeAgent();
  const first = answersOf(id);
  await first.ready;
  await administrator.call(`${id}:calls.send`, { text: "Hello" });
  harness.says("member-1", "Before");
  await until(() => first.heard.length === 1);
  end();
  await start();
  await untilOutput(id, "status", "free");
  harness.says("member-1", "After");
  await until(() => first.heard.length === 2);
  expect(first.heard).toEqual(["Before", "After"]);
});

test("two that are sent at the same time are in the same conversation", async () => {
  const id = await makeAgent();
  await Promise.all(["one", "two"].map((text) => administrator.call(`${id}:calls.send`, { text })));
  expect(harness.given("startSession").map(({ text }) => text)).toEqual(["one"]);
  expect(harness.given("send").map(({ text }) => text)).toEqual(["two"]);
});

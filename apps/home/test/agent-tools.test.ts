import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { announceMadeUpProxy, startMadeUpModel, type Asked, type MadeUpAnswer, type MadeUpModel } from "@f1/model-providers-sdk/testing";
import { defineType, linkType, mcpTools, type Client, type LiveObject, type OwnedObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startOrchestrator } from "../../../plugins/orchestrator/src/plugin-server/orchestrator.ts";
import { startSimpleHarness } from "../../../plugins/simple-harness/src/plugin-server/simple-harness.ts";
import home1 from "../src/app.ts";

/* What an agent of the orchestrator can do in Home 1 with the tools that its definition gives it. The plugin MCP does not run. The model is made up, and uses the tools that a test says. */

const pluginSecret = "made-up plugin";
const lampType = defineType({
  name: "acme.lamp@1",
  inputs: { on: { portType: "state", valueType: "boolean@1" } },
  outputs: { on: { portType: "state", valueType: "boolean@1" } },
});
const gardenTools = defineType({
  name: "garden.tools@1",
  calls: {
    water: { name: "Water the garden", description: "Opens the valve", arguments: { minutes: { valueType: "number@1" } }, result: "json@1" },
    report: { name: "Report", description: "Has the name of a tool of the orchestrator", result: "json@1" },
  },
});
const common = ["f1/find_objects", "f1/read_objects", "f1/read_history", "f1/set_input", "f1/call"];

let hub: TestHub;
let model: MadeUpModel;
let person: Client;
let folder: string;
/** What the lamps and the valve have been asked. */
let done: unknown[];
let orchestrator: { client: Client; close(): void };
let stopHarness: () => Promise<void>;

beforeEach(async () => {
  done = [];
  hub = await startTestHub({ approveAll: false, plugins: ["orchestrator", "simple-harness", "model-providers", "garden"], access: home1.access, pluginSecret });
  model = startMadeUpModel();
  person = await hub.connectAdministrator();
  folder = await realpath(await mkdtemp(`${tmpdir()}/f1-agent-tools-`));
  announceMadeUpProxy(await plugin("model-providers"), model.address, ["simple-harness"]);
  const harness = startSimpleHarness(await plugin("simple-harness"));
  stopHarness = () => harness.stop();
  await start();
  const garden = await plugin("garden");
  for (const name of ["lamp", "freezer"]) {
    const lamp: OwnedObject = garden.announce(name, {
      type: [lampType], name: name.toUpperCase(), outputs: { on: { value: false } },
      ...(name === "freezer" && { tags: { protected: ["yes"] } }),
      onInput: { on: (value: unknown) => (done.push([name, value]), lamp.patch({ outputs: { on: { value } } } as never)) },
    } as never) as unknown as OwnedObject;
  }
  garden.announce("tools", {
    type: [mcpTools, gardenTools],
    outputs: { tools: { value: [{ call: "water", name: "water_garden", level: "control" }, { call: "report", name: "report", level: "look" }] } },
    onCall: { water: ({ minutes }: { minutes: number }, { from }: { from?: string }) => (done.push(["water", minutes, from]), { text: "It is watered", did: { name: "Garden", link: "#/explorer/garden/tools", what: `${minutes} minutes` } }), report: () => ({ text: "Never" }) },
  } as never);
  await until(async () => (await person.get("garden/tools:online").catch(() => false)) === true);
  await until(async () => (await person.get("simple-harness/type:outputs.usable.value").catch(() => false)) === true);
});
afterEach(async () => {
  await stopHarness();
  end();
  await hub.stop();
  await model.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});

const plugin = (name: string) => hub.connect(name, { secret: pluginSecret });
async function start() {
  const client = await plugin("orchestrator");
  orchestrator = { client, close: await startOrchestrator(client, { filesFolder: folder, url: hub.url }) };
}
function end() {
  orchestrator.close();
  orchestrator.client.close();
}
const until = async (isSo: () => unknown) => {
  while (!(await isSo())) await Bun.sleep(2);
};
const call = (address: string, given: object = {}) => person.call(address, given as never) as Promise<any>;
const outputs = async (id: string) => Object.fromEntries(Object.entries(((await person.get(id)) as LiveObject).outputs).map(([name, output]) => [name, output.value])) as Record<string, any>;

const about = { name: "House agent", role: "", canDo: "", instructions: "", harness: "simple-harness", models: [], mode: "Plan" };
async function make(tools?: string[]) {
  const definition = (await call("orchestrator/definitions:calls.create", { ...about, ...(tools && { tools }) })) as string;
  const agent = (await call("orchestrator/members:calls.create", { name: "House agent", definition })) as string;
  await until(async () => (await outputs(agent)).status === "free");
  return { definition, agent, client: `client/${definition.replace("/", "-")}` };
}
/** Waits until the client of the definition asks for it, as an administrator does. */
async function approve(client: string) {
  await until(async () => (await person.get(`${client}:outputs.waiting.value`).catch(() => undefined)) === true);
  await call(`${client}:calls.approve`, { role: "role/agent" });
  await until(async () => (await person.get(`${client}:outputs.connections.value`)) === 1);
}
/** Lets the agent use one tool, and gives what it was answered. */
async function use(agent: string, tool: string, given: Record<string, unknown> = {}): Promise<string> {
  const { promise, resolve } = Promise.withResolvers<string>();
  let hasUsed = false;
  model.answerWith((asked: Asked): MadeUpAnswer => {
    if (!hasUsed) {
      hasUsed = true;
      return { uses: [{ tool, given }] };
    }
    resolve(asked.last);
    return { says: "Done." };
  });
  await call(`${agent}:calls.send`, { text: "Go on" });
  const answer = await promise;
  await until(async () => (await outputs(agent)).status === "free");
  return answer;
}

test("a definition can choose the common tools and those of the plugins, and has none from the start", async () => {
  const offered = (await call("orchestrator/agent-tools:calls.offered")) as { id: string; plugin: string; title: string; level: string }[];
  expect(offered.map(({ id }) => id)).toEqual([...common, "garden/water_garden"]);
  expect(offered.find(({ id }) => id === "garden/water_garden")).toMatchObject({ plugin: "garden", title: "Water the garden", level: "control" });
  const { definition } = await make();
  expect((await outputs(definition)).tools).toEqual([]);
});

test("an agent without tools is told about none, cannot change anything, and has no client", async () => {
  const { agent, client } = await make();
  expect(await use(agent, "set_input", { id: "garden/lamp", input: "on", value: "true" })).toMatch(/no tool/i);
  expect(model.asked[0]!.tools.filter((name) => common.some((id) => id.endsWith(`/${name}`)))).toEqual([]);
  expect(done).toEqual([]);
  await expect(person.get(client)).rejects.toThrow("does not exist");
});

test("an agent is told only about the tools that it has", async () => {
  const { agent } = await make(["f1/find_objects", "garden/water_garden", "gone/tool"]);
  await use(agent, "find_objects");
  const { tools, messages } = model.asked[0]!;
  expect(tools).toContain("find_objects");
  expect(tools).toContain("water_garden");
  for (const name of ["set_input", "call", "read_objects", "tool"]) expect(tools).not.toContain(name);
  expect(JSON.stringify(messages[0])).toContain("You can use Framework1");
});

test("tools work when an administrator has approved the definition, and what the agent has done is listed, also after a restart", async () => {
  const { agent, client } = await make(["f1/set_input", "garden/water_garden"]);
  await until(async () => (await person.get(`${client}:outputs.waiting.value`).catch(() => undefined)) === true);
  expect(await use(agent, "set_input", { id: "garden/lamp", input: "on", value: "true" })).toContain("An administrator must first approve it");
  expect(done).toEqual([]);
  await approve(client);
  expect(await use(agent, "set_input", { id: "garden/lamp", input: "on", value: "on" })).not.toContain("on = true");
  expect(await use(agent, "set_input", { id: "garden/lamp", input: "on", value: "true" })).toContain("on = true");
  expect(await use(agent, "water_garden", {})).toContain("The argument minutes is missing");
  expect(await use(agent, "water_garden", { minutes: 5 })).toContain("It is watered");
  // The plugin is asked by the client of the definition, and not by the orchestrator.
  expect(done).toEqual([["lamp", true], ["water", 5, client.slice("client/".length)]]);
  const expected = [{ name: "Garden", what: "5 minutes" }, { name: "LAMP", what: "on = true" }];
  expect((await outputs(agent)).actions).toMatchObject(expected);
  expect((await outputs(agent)).actions[0].at).toBeGreaterThan(Date.now() - 600_000);

  end();
  await until(async () => (await person.get(`${client}:outputs.connections.value`)) === 0);
  await start();
  await until(async () => (await person.get(`${client}:outputs.connections.value`)) === 1);
  await until(async () => (await outputs(agent)).status === "free");
  expect((await outputs(agent)).actions).toMatchObject(expected);
  await use(agent, "water_garden", { minutes: 1 });
  expect(done).toHaveLength(3);
});

test("a protected object is out of reach, also through a link", async () => {
  const { agent, client } = await make(common);
  await approve(client);
  expect(await use(agent, "set_input", { id: "garden/freezer", input: "on", value: "true" })).toContain("protected");
  const garden = await hub.connect("flow-of-somebody", { secret: "made-up", onWaiting: () => void call("client/flow-of-somebody:calls.approve", { role: "role/administrator" }) });
  garden.announce("link", { type: [linkType], from: "garden/lamp:outputs.on", to: "garden/freezer:inputs.on" } as never);
  await until(async () => (await person.get("flow-of-somebody/link:online").catch(() => false)) === true);
  expect(await use(agent, "set_input", { id: "garden/lamp", input: "on", value: "true" })).toContain("FREEZER");
  // The link itself sends what the lamp is when it is made.
  expect(done.filter((each) => (each as unknown[])[1] !== false)).toEqual([]);
});

test("a tool that is taken away is refused at once, also in a session that began with it", async () => {
  const { agent, client, definition } = await make(common);
  await approve(client);
  expect(await use(agent, "set_input", { id: "garden/lamp", input: "on", value: "true" })).toContain("on = true");
  await call(`${definition}:calls.save`, { ...about, tools: ["f1/read_objects"] });
  expect(await use(agent, "set_input", { id: "garden/lamp", input: "on", value: "false" })).toContain("You have no tool set_input");
  await call(`${definition}:calls.save`, about);
  await until(async () => (await person.get(`${client}:outputs.connections.value`)) === 0);
  expect(await use(agent, "read_objects", { ids: ["garden/lamp"] })).toContain("You have no tool");
  expect(done).toEqual([["lamp", true]]);
});

test("a definition that loses its tools while its client waits, and gets them again, has one client", async () => {
  const { agent, client, definition } = await make(common);
  await until(async () => (await person.get(`${client}:outputs.waiting.value`).catch(() => undefined)) === true);
  await call(`${definition}:calls.save`, about);
  await call(`${definition}:calls.save`, { ...about, tools: common });
  await approve(client);
  expect(await use(agent, "find_objects", { text: "lamp" })).toContain("garden/lamp");
});

test("a client that is disabled or removed stops the tools, and one that is removed asks for approval again", async () => {
  const { agent, client } = await make(common);
  await approve(client);
  await call(`${client}:calls.setDisabled`, { value: true });
  await until(async () => (await person.get(`${client}:outputs.disabled.value`)) === true);
  expect(await use(agent, "find_objects")).toContain("disabled your access");
  await call(`${client}:calls.setDisabled`, { value: false });
  await until(async () => (await person.get(`${client}:outputs.connections.value`)) === 1);
  await until(async () => (await use(agent, "find_objects", { text: "lamp" })).includes("garden/lamp"));
  await call(`${client}:calls.withdraw`);
  await until(async () => (await person.get(`${client}:outputs.waiting.value`).catch(() => undefined)) === true);
  expect(await use(agent, "find_objects")).toContain("An administrator must first approve it");
  await approve(client);
  await until(async () => (await use(agent, "find_objects", { text: "lamp" })).includes("garden/lamp"));
});

test("an agent with all tools can neither give itself more, nor allow its own commands", async () => {
  const { agent, client, definition } = await make(common);
  await approve(client);
  for (const [id, name, given] of [
    [agent, "setAllowedCommands", { commands: ["del *"] }],
    [agent, "setMode", { mode: "Accept edits" }],
    [agent, "send", { text: "Hello" }],
    [definition, "save", { ...about, tools: common }],
    ["orchestrator/members", "create", { name: "Another", definition }],
  ] as const) {
    expect({ name, answer: await use(agent, "call", { id, call: name, arguments: given }) }).toEqual({ name, answer: expect.stringContaining("An agent cannot make this call") });
  }
  expect(await outputs(agent)).toMatchObject({ mode: "Plan", allowedCommands: [] });
});

test("the role Agent changes nothing of the orchestrator, whichever types it has", async () => {
  const types = Object.keys(await person.get({ type: "type@1" })).map((id) => id.replace(/^type\/|@\d+$/g, "")).filter((type) => type.startsWith("orchestrator."));
  expect(types.length).toBeGreaterThan(10);
  const rules = (await person.get("role/agent:outputs.typeRules.value")) as { type: string; level: string }[];
  expect(types.filter((type) => !rules.some((rule) => rule.type === type && ["read", "use"].includes(rule.level)))).toEqual([]);
});

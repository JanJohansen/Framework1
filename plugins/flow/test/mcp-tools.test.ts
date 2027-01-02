import { afterEach, beforeEach, expect, test } from "bun:test";
import { mcpTools, type McpAnswer, type McpTool, type LiveObject } from "@f1/sdk";
import { blockTypes } from "../src/types/block-types.ts";
import type { BlockNode, FlowGraph } from "../src/types/flow-graph.ts";
import { latestOf, type ScriptType, type ScriptVersion } from "../src/types/script-types.ts";
import { problemOf, startFlows, type RunningFlows } from "./running-flows.ts";

// The tools that the plugin gives AI agents, for flows and for script types.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());

/** Uses the tool in the way that the plugin MCP does. */
async function use(name: string, given: object = {}): Promise<McpAnswer> {
  const [id] = Object.keys(await flows.browser.get({ type: mcpTools.name }));
  const { call } = ((await flows.object(id!)).outputs.tools!.value as McpTool[]).find((tool) => tool.name === name)!;
  return (await flows.browser.call(`${id}:calls.${call}`, given as never)) as McpAnswer;
}
const refusal = (name: string, given: object) => problemOf(use(name, given));
const draftOf = async (flow: string) => (await flows.object(flow)).outputs.draft!.value as FlowGraph;
const nodes = [{ id: "switch", object: "home/switch" }, { id: "wait", type: "flow.delay@1", name: "Five minutes", settings: { offAfter: 300_000 } }, { id: "lamp", object: "home/lamp" }];
const links = ["switch.outputs.on > wait.inputs.on", "wait.outputs.on > lamp.inputs.on"];

test("several streams go to one input only when it accepts several senders", async () => {
  const sound = { portType: "stream", valueType: "audio@1" } as const;
  const ignore = () => {};
  for (const name of ["left", "right"]) flows.home.client.announce(name, { type: ["acme.microphone@1"], definition: { outputs: { sound } }, onStreamOutput: { sound: ignore } } as never);
  flows.home.client.announce("speaker", { type: ["acme.speaker@1"], definition: { inputs: { mixed: { ...sound, severalSenders: true }, single: sound } }, onStreamInput: { mixed: ignore, single: ignore } } as never);
  const check = async (input: string) => (await use("check_flow", { nodes: ["left", "right", "speaker"].map((id) => ({ id, object: `home/${id}` })), links: [`left.outputs.sound > speaker.inputs.${input}`, `right.outputs.sound > speaker.inputs.${input}`] })).text;
  expect(await check("single")).toContain("only one stream");
  expect(await check("mixed")).not.toContain("only one stream");
});

test("the guide has every block with its settings and ports, also those that users have made", async () => {
  await use("save_script_type", { name: "Average", description: "Finds the middle", category: "Values", inputs: [{ name: "first", valueType: "number@1" }], outputs: [{ name: "middle", valueType: "number@1" }], code: "function setup() {}" });
  const { text } = await use("read_flow_guide");
  for (const { name, title } of blockTypes) expect(text).toContain(`${name}, ${title}`);
  for (const part of ["offAfter", "outputs.becameTrue", "calls.toggle", '"above" (is above)', "in milliseconds", "flow.script.average@1, Average", "outputs.middle", "Finds the middle", "onChange(run"]) expect(text).toContain(part);
});

test("the examples in the guide have nothing wrong with them, and run", async () => {
  const { text } = await use("read_flow_guide");
  const examples = [...text.matchAll(/^\{"name".*\}$/gm)].map(([line]) => JSON.parse(line.replaceAll("acme/float", "home/switch").replaceAll("acme/pump", "home/lamp")) as { name: string; nodes: unknown[]; links: string[] });
  expect(examples.length).toBeGreaterThan(1);
  for (const example of examples) {
    const { changed } = await use("save_flow_draft", example);
    const id = `flow/${changed!.link.split("/").at(-1)}`;
    await flows.browser.call(`${id}:calls.deploy`);
    await flows.untilIs(`${id}:outputs.running.value`, true);
    await flows.settled();
    for (const node of example.nodes as { id: string; type?: string }[]) if (node.type) expect((await flows.read(`${id}/${node.id}:outputs.error.value`)) ?? []).toEqual([]);
  }
});

test("a flow is made as a draft that does nothing, with the nodes beside each other in the order of the links", async () => {
  const { text, changed } = await use("save_flow_draft", { name: "Hall light", nodes, links });
  expect(changed).toEqual({ name: "Hall light", link: "#/flow/hall-light" });
  expect(text).toContain("flow/hall-light");
  expect(text).toContain("Deploy");
  const { outputs } = await flows.object("flow/hall-light");
  expect(outputs).toMatchObject({ running: { value: false }, draftVersion: { value: 1 } });
  expect(outputs.deployed).toBeUndefined();
  const flowGraph = await draftOf("flow/hall-light");
  const [source, wait, lamp] = flowGraph.nodes;
  expect(source).toMatchObject({ name: "Switch" });
  expect(source!.x < wait!.x && wait!.x < lamp!.x).toBe(true);
  expect(flowGraph.links).toEqual([{ id: "l1", from: { node: "switch", port: "outputs.on" }, to: { node: "wait", port: "inputs.on" } }, { id: "l2", from: { node: "wait", port: "outputs.on" }, to: { node: "lamp", port: "inputs.on" } }]);
  await flows.browser.call("flow/hall-light:calls.deploy");
  await flows.untilIs("flow/hall-light:outputs.running.value", true);
});

test("a draft is changed without losing what the agent does not mention", async () => {
  await use("save_flow_draft", { name: "Hall light", nodes, links });
  const before = await draftOf("flow/hall-light");
  const moved = { ...before, nodes: before.nodes.map((node) => (node.id === "wait" ? { ...node, x: 700, y: 300, width: 400, hidden: ["calls.pulse"] } : node)) };
  await flows.browser.call("flow/hall-light:calls.saveDraft", { flowGraph: moved });
  const { text } = await use("read_flow", { id: "flow/hall-light" });
  expect(text).toContain("version 2");
  expect(text).toContain(links[0]!);
  await use("save_flow_draft", { id: "flow/hall-light", basedOn: 2, nodes: [{ id: "switch" }, { id: "wait", type: "flow.delay@1", settings: { onAfter: 1000 } }, { id: "lamp" }, { id: "either", type: "flow.or@1" }], links: ["switch.outputs.on > either.inputs.a", ...links] });
  const after = await draftOf("flow/hall-light");
  expect(after.nodes[1]).toMatchObject({ x: 700, y: 300, width: 400, hidden: ["calls.pulse"], name: "Five minutes", settings: { onAfter: 1000, offAfter: 300_000 } });
  expect(after.links.map(({ id, to }) => `${id} ${to.node}`)).toEqual(["l3 either", "l1 wait", "l2 lamp"]);
});

test("all that is wrong is said at once, and nothing is saved", async () => {
  const wrong = {
    nodes: [
      { id: "switch", object: "home/switch" },
      { id: "gone", object: "home/nothing" },
      { id: "wait", type: "flow.delay@1", settings: { onAfter: "long", offWhen: 3 }, colour: "red" },
      { id: "set", type: "flow.sett@1" },
      { id: "level", type: "flow.compare@1", settings: { with: 5, how: "above" }, values: { size: 3 } },
      { id: "code", type: "flow.script@1", settings: { inputs: [{ name: "log", valueType: "number@1" }], code: "function setup() { let = ; }" } },
      { id: "lamp", object: "home/lamp" },
    ],
    links: ["switch.outputs.on > lamp.inputs.level", "switch.outputs.on > lamp.calls.blink", "switch.outputs.off > lamp.inputs.on", "switch.outputs.on > nobody.inputs.on", "switch to lamp", "switch.outputs.level > lamp.inputs.level", "level.outputs.result > lamp.inputs.on", "switch.outputs.on > lamp.inputs.on"],
  };
  const { text } = await use("check_flow", wrong);
  const expected = ['"home/nothing" does not exist', "Wait before it becomes true", 'no setting "offWhen"', '"colour"', '"flow.sett@1"', '"size", which is not an input', '"log" cannot be the name', "One is a boolean, and the other is a number", "A state cannot start a call", 'no output "off", but on, level, pressed, chosen', 'no node "nobody"', '"switch to lamp"', "only one state"];
  for (const part of expected) expect(text).toContain(part);
  expect(text).toMatch(/"code": .*Line 1/);
  expect(await refusal("save_flow_draft", { name: "Wrong", ...wrong })).toContain("Nothing was saved");
  expect(Object.keys(await flows.browser.get({ type: "flow.flow@1" }))).toEqual([]);
  expect((await use("check_flow", { nodes, links })).text).toContain("Nothing is wrong");
});

test("an agent does not overwrite a draft that somebody has changed meanwhile", async () => {
  await use("save_flow_draft", { name: "Hall light", nodes, links });
  await flows.browser.call("flow/hall-light:calls.saveDraft", { flowGraph: { nodes: [], links: [] } });
  expect(await refusal("save_flow_draft", { id: "flow/hall-light", basedOn: 1, nodes, links })).toContain("now version 2");
  expect(await refusal("save_flow_draft", { id: "flow/hall-light", nodes, links })).toContain("basedOn");
  expect(await refusal("save_flow_draft", { id: "flow/nothing", basedOn: 1, nodes, links })).toContain("no flow");
  expect(await refusal("save_flow_draft", { nodes, links })).toContain("name");
  expect((await draftOf("flow/hall-light")).nodes).toEqual([]);
});

test("an agent reads errors and what a script has written in its log, also when nobody followed it", async () => {
  const code = `function setup() {\n  log("begins");\n  inputs.level.onChange((value) => {\n    log("level", value);\n    if (value > 5) throw new Error("Too much");\n  });\n}`;
  await use("save_flow_draft", { name: "Watch", nodes: [{ id: "switch", object: "home/switch" }, { id: "code", type: "flow.script@1", name: "Watcher", settings: { inputs: [{ name: "level", valueType: "number@1" }], code } }], links: ["switch.outputs.level > code.inputs.level"] });
  await flows.browser.call("flow/watch:calls.deploy");
  flows.home.switch.patch({ outputs: { level: { value: 7 } } });
  await flows.untilIs("flow/watch/code:outputs.error.value", ["Line 5: Too much"]);
  const { text } = await use("read_flow", { id: "flow/watch" });
  for (const part of ["It runs", "Line 5: Too much", "begins", "level 7", "function setup()"]) expect(text).toContain(part);
});

test("the log of a script that has stopped its flow can still be read", async () => {
  const code = `function setup() {\n  log("last words");\n  setTimeout(() => process.exit(), 20);\n}`;
  await use("save_flow_draft", { name: "Ends", nodes: [{ id: "code", type: "flow.script@1", settings: { code } }], links: [] });
  await flows.browser.call("flow/ends:calls.deploy");
  await flows.untilIs("flow/ends:outputs.running.value", false);
  expect((await use("read_flow", { id: "flow/ends" })).text).toMatch(/It has stopped[^]*ended the flow[^]*last words/);
});

test("only the level Run has tools that let something run, and none removes anything", async () => {
  const [id] = Object.keys(await flows.browser.get({ type: mcpTools.name }));
  const tools = (await flows.object(id!)).outputs.tools!.value as McpTool[];
  expect(tools.map(({ name, level }) => `${name} ${level}`)).toEqual(["read_flow_guide look", "read_flow look", "check_flow look", "save_flow_draft make", "read_script_type look", "save_script_type make", "deploy_flow run", "restart_flow run", "set_flow_disabled run", "give_script_version run"]);
});

const typeNow = async () => (await flows.object("flow/script-types/doubling")).outputs.versions!.value as ScriptVersion[];
const doubling = { name: "Doubling", category: "Values", inputs: [{ name: "value", valueType: "number@1" }], outputs: [{ name: "double", valueType: "number@1" }], code: "function setup() {\n  inputs.value.onChange((value) => {\n    outputs.double.value = value * 2;\n  });\n}" };

test("a script type is made and used in a flow, and a new version changes no node", async () => {
  const { text, changed } = await use("save_script_type", doubling);
  expect(changed).toEqual({ name: "Doubling", link: "#/explorer/flow/script-types/doubling" });
  expect(text).toContain("flow.script.doubling@1");
  await use("save_flow_draft", { name: "Twice", nodes: [{ id: "switch", object: "home/switch" }, { id: "twice", type: "flow.script.doubling@1" }], links: ["switch.outputs.level > twice.inputs.value"] });
  await flows.browser.call("flow/twice:calls.deploy");
  flows.home.switch.patch({ outputs: { level: { value: 4 } } });
  await flows.untilIs("flow/twice/twice:outputs.double.value", 8);

  const read = await use("read_script_type", { id: "flow/script-types/doubling" });
  for (const part of ["version 1", "value * 2", "Twice"]) expect(read.text).toContain(part);
  const again = await use("save_script_type", { id: "flow/script-types/doubling", basedOn: 1, inputs: [...doubling.inputs, { name: "times", valueType: "number@1", startsWith: 3 }], code: doubling.code.replace("* 2", "* (inputs.times.value ?? 2)") });
  expect(again.text).toContain("version 2");
  expect(again.text).toContain("Twice");
  const [first, second] = await typeNow();
  // What was not mentioned stays, and a port with the same name is the same port, so that its links follow it.
  expect(second).toMatchObject({ number: 2, inputs: [{ key: first!.inputs[0]!.key, name: "value" }, { name: "times", startsWith: 3 }], outputs: first!.outputs });
  expect(((await flows.object("flow/twice")).outputs.deployed!.value as FlowGraph).nodes[1] as BlockNode).toMatchObject({ type: "flow.script.doubling@1" });
});

test("an agent writes and reads the notes of a script type, and notes alone make no new version", async () => {
  await use("save_script_type", { ...doubling, notes: "Doubles a number." });
  const read = async () => (await use("read_script_type", { id: "flow/script-types/doubling" })).text;
  expect(await read()).toContain("Doubles a number.");
  const { text, changed } = await use("save_script_type", { id: "flow/script-types/doubling", basedOn: 1, notes: "Doubles.\nNothing else." });
  expect(text).toContain("still has version 1");
  expect(changed).toEqual({ name: "Doubling", link: "#/explorer/flow/script-types/doubling" });
  expect(await read()).toContain("Doubles.\nNothing else.");
  expect((await typeNow()).length).toBe(1);
  // The notes that are not mentioned stay, and both can be changed together.
  await use("save_script_type", { id: "flow/script-types/doubling", basedOn: 1, code: "function setup() {}" });
  expect(await read()).toContain("Nothing else.");
  expect(await refusal("save_script_type", { id: "flow/script-types/doubling", basedOn: 1, notes: "Late" })).toContain("newer version");
  await use("save_script_type", { id: "flow/script-types/doubling", basedOn: 2, notes: "Now empty", code: doubling.code });
  expect(await read()).toContain("Now empty");
  expect((await typeNow()).length).toBe(3);
  expect(await refusal("save_script_type", { id: "flow/script-types/doubling", basedOn: 3 })).toContain("what is to be changed");
});

test("a script type that is wrong, or based on an old version, is refused in words", async () => {
  expect(await refusal("save_script_type", { ...doubling, inputs: [{ name: "the value", valueType: "number@1" }], code: "function setup() {\n  if (\n}" })).toMatch(/"the value" cannot be the name of a port(.|\n)*Line \d/);
  expect(await refusal("save_script_type", { ...doubling, code: "const nothing = 1;" })).toContain("setup");
  expect(await refusal("save_script_type", { ...doubling, name: undefined })).toContain("name");
  await use("save_script_type", doubling);
  await use("save_script_type", { id: "flow/script-types/doubling", basedOn: 1, code: "function setup() {}" });
  expect(await refusal("save_script_type", { id: "flow/script-types/doubling", basedOn: 1, code: "function setup() { log(1); }" })).toContain("newer version");
  const type = { versions: await typeNow() } as unknown as ScriptType;
  expect(latestOf(type).code).toBe("function setup() {}");
  expect(((await flows.object("flow/script-types/doubling")) as LiveObject).name).toBe("Doubling");
});

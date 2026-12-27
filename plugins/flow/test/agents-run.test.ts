import { afterEach, beforeEach, expect, test } from "bun:test";
import { agentTools, type AgentAnswer, type AgentTool } from "@f1/sdk";
import type { Drawing } from "../src/types/drawing.ts";
import { problemOf, startFlows, type RunningFlows } from "./running-flows.ts";

// What an agent with the level Run does with flows, and how the user takes it back.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());

async function use(name: string, given: object = {}): Promise<AgentAnswer> {
  const [id] = Object.keys(await flows.browser.get({ type: agentTools.name }));
  const { call } = ((await flows.object(id!)).outputs.tools!.value as AgentTool[]).find((tool) => tool.name === name)!;
  return (await flows.browser.call(`${id}:calls.${call}`, given as never)) as AgentAnswer;
}
const refusal = (name: string, given: object) => problemOf(use(name, given));
const ask = (call: string, given: object = {}) => flows.browser.call(`${hall}:calls.${call}`, given as never);
const hall = "flow/hall-light";
const nodes = [{ id: "switch", object: "home/switch" }, { id: "invert", type: "flow.or@1" }, { id: "lamp", object: "home/lamp" }];
const links = ["switch.outputs.on > invert.inputs.a", "invert.outputs.result > lamp.inputs.on"];
const draw = (more: object = {}) => use("save_flow_draft", { name: "Hall light", nodes, links, ...more });
/** The nodes of a drawing of the flow, in short form. */
const nodesOf = async (which: "deployed" | "draft") => ((await flows.read(`${hall}:outputs.${which}.value`)) as Drawing | undefined)?.nodes.map(({ id }) => id).filter((id) => id !== "probe");
const byAgent = () => flows.read(`${hall}:outputs.deployedByAgent.value`);

test("an agent deploys the draft that it has read, and is told how it goes", async () => {
  await draw();
  expect(await refusal("deploy_flow", { id: hall, basedOn: 0 })).toContain("now version 1");
  expect(await nodesOf("deployed")).toBeUndefined();
  const { text, did } = await use("deploy_flow", { id: hall, basedOn: 1 });
  expect(text).toContain("It runs");
  expect(text).toContain("no errors");
  expect(did).toEqual({ name: "Hall light", link: "#/flow/hall-light", what: "Deployed" });
  expect(await refusal("deploy_flow", { id: hall, basedOn: 1 })).toContain("nothing to deploy");
});

test("an agent is told what a script does wrong and has written, restarts the flow, and disables it", async () => {
  await use("save_flow_draft", { name: "Hall light", nodes: [{ id: "code", type: "flow.script@1", name: "Counter", settings: { code: 'function setup() {\n  log("begins");\n  throw new Error("Too much");\n}' } }], links: [] });
  const { text } = await use("deploy_flow", { id: hall, basedOn: 1 });
  for (const part of ["Too much", "Counter: begins"]) expect(text).toContain(part);
  expect((await use("restart_flow", { id: hall })).text).toContain("begins");
  expect((await use("set_flow_disabled", { id: hall, disabled: true })).text).toContain("since it is disabled");
  expect(await flows.read(`${hall}:outputs.running.value`)).toBe(false);
  expect((await use("set_flow_disabled", { id: hall, disabled: false })).did!.what).toBe("Enabled");
  expect(await flows.read(`${hall}:outputs.running.value`)).toBe(true);
});

test("the user brings back what ran before the agent began, also after a restart", async () => {
  await draw();
  await ask("deploy");
  expect(await byAgent()).toBeUndefined();
  for (const [basedOn, id] of [[1, "first"], [2, "second"]] as const) {
    await use("save_flow_draft", { id: hall, basedOn, nodes: [...nodes, { id, type: "flow.or@1" }], links });
    await use("deploy_flow", { id: hall, basedOn: basedOn + 1 });
  }
  expect(await nodesOf("deployed")).toContain("second");
  await flows.restartEngine();
  await ask("bringBack");
  expect(await nodesOf("deployed")).toEqual(["switch", "invert", "lamp"]);
  expect(await nodesOf("draft")).toBeUndefined();
  expect(await byAgent()).toBeUndefined();
  expect(await flows.read(`${hall}/second`)).toBeUndefined();
  expect(await problemOf(ask("bringBack"))).toContain("nothing to bring back");
  flows.home.switch.patch({ outputs: { on: { value: true } } });
  await flows.untilIs("home/lamp:outputs.on.value", true);
});

test("a flow that had never run becomes a draft again", async () => {
  await draw();
  await use("deploy_flow", { id: hall, basedOn: 1 });
  await ask("bringBack");
  expect(await nodesOf("deployed")).toBeUndefined();
  expect(await nodesOf("draft")).toEqual(["switch", "invert", "lamp"]);
  expect(await flows.read(`${hall}:outputs.running.value`)).toBe(false);
  expect(await flows.read(`${hall}/invert`)).toBeUndefined();
  await flows.restartEngine();
  expect(await nodesOf("draft")).toEqual(["switch", "invert", "lamp"]);
  // It can be deployed as any other.
  await ask("deploy");
  await flows.untilIs(`${hall}:outputs.running.value`, true);
});

test("the user keeps it, or decides by deploying", async () => {
  await draw();
  await use("deploy_flow", { id: hall, basedOn: 1 });
  await ask("keepChange");
  expect(await byAgent()).toBeUndefined();
  expect(await nodesOf("deployed")).toEqual(["switch", "invert", "lamp"]);
  await use("save_flow_draft", { id: hall, basedOn: 1, nodes: nodes.slice(0, 1), links: [] });
  await use("deploy_flow", { id: hall, basedOn: 2 });
  expect(await byAgent()).toMatchObject({ before: { nodes: [{ id: "switch" }, { id: "invert" }, { id: "lamp" }] } });
  await ask("deploy");
  expect(await byAgent()).toBeUndefined();
});

test("an agent does nothing with a flow that is protected, or that has a link to something that is", async () => {
  await draw();
  const protect = (id: string, tags: object = { protected: ["yes"] }) => flows.browser.patch(id, { userTags: tags } as never);
  await protect("home/lamp");
  expect(await refusal("deploy_flow", { id: hall, basedOn: 1 })).toContain("links to Lamp, which the user has protected");
  expect(await nodesOf("deployed")).toBeUndefined();
  // The user can, and an agent then cannot take away what looks after the lamp.
  await ask("deploy");
  await use("save_flow_draft", { id: hall, basedOn: 1, nodes: nodes.slice(0, 1), links: [] });
  expect(await refusal("deploy_flow", { id: hall, basedOn: 2 })).toContain("protected");
  expect(await refusal("set_flow_disabled", { id: hall, disabled: true })).toContain("protected");
  await protect("home/lamp", { protected: null });
  await protect(hall);
  expect(await refusal("restart_flow", { id: hall })).toContain("protected the flow Hall light");
  // What only gives something to a flow is not controlled by it.
  await protect(hall, { protected: null });
  await protect("home/switch");
  expect((await use("deploy_flow", { id: hall, basedOn: 2 })).text).toContain("It runs");
});

test("an agent gives nodes a new version of a script type, and the user takes it back although old versions are removed", async () => {
  const doubling = { inputs: [{ name: "value", valueType: "number@1" }], outputs: [{ name: "double", valueType: "number@1" }], code: "function setup() {}" };
  const id = "flow/script-types/doubling";
  await flows.browser.patch("flow/engine", { config: { removeOldVersions: "atOnce" } });
  await use("save_script_type", { name: "Doubling", category: "Values", ...doubling });
  await use("save_flow_draft", { name: "Hall light", nodes: [{ id: "twice", type: "flow.script.doubling@1" }, { id: "own", type: "flow.script.doubling@1", settings: { ...doubling, code: "function setup() { log(1); }" } }], links: [] });
  await ask("deploy");
  await use("save_script_type", { id, basedOn: 1, code: "function setup() { log('new'); }" });
  expect(await refusal("give_script_version", { id, nodes: [`${hall}/own`, `${hall}/nobody`] })).toMatch(/would lose the changes[^]*nobody is not a node/);
  const { text, did } = await use("give_script_version", { id, nodes: [`${hall}/twice`] });
  expect(text).toContain("new");
  expect(did).toEqual({ name: "Doubling", link: "#/explorer/flow/script-types/doubling", what: "Version 2 given to Hall light" });
  const typeOfTwice = async () => ((await flows.read(`${hall}:outputs.deployed.value`)) as Drawing).nodes.find((node) => node.id === "twice");
  expect(await typeOfTwice()).toMatchObject({ type: "flow.script.doubling@2" });
  await ask("bringBack");
  expect(await typeOfTwice()).toMatchObject({ type: "flow.script.doubling@1" });
  await flows.untilIs(`${hall}:outputs.running.value`, true);
});

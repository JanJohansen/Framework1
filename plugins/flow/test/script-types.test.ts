import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pluginConfiguration } from "@f1/sdk";
import type { BlockNode, DrawnLink } from "../src/types/flow-graph.ts";
import type { ScriptVersion } from "../src/types/script-types.ts";
import { block, linked, problemOf, startFlows, theLamp, theSwitch, type RunningFlows } from "./running-flows.ts";

// Scripts that are made once and used in many flows, in versions.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());

const input = (name: string, more: object = {}) => ({ name, valueType: "number@1", ...more });
/** Sets its output to its input times something. */
const content = (times: number, more: object = {}) => ({
  inputs: [input("level"), input("extra", { startsWith: 1 })],
  calls: [],
  outputs: [{ name: "product", valueType: "number@1" }],
  events: [],
  code: `let sets = 0;\nfunction setup() {\n  const update = () => (outputs.product.value = (inputs.level.value ?? 0) * ${times} + (inputs.extra.value ?? 0));\n  inputs.level.onChange(update); update();\n}`,
  ...more,
});
const make = (name = "Times", given = content(10)) => flows.browser.call("flow/engine:calls.createScriptType", { name, category: "Values", version: given }) as Promise<string>;
const versionsOf = async (type: string) => ((await flows.read(`${type}:outputs.versions.value`)) as ScriptVersion[]).map(({ number }) => number);
const typed = (id: string, version: number, more: Partial<BlockNode> = {}): BlockNode => ({ ...block(id, "script"), type: `flow.script.times@${version}`, ...more });
const product = (flow: string, node = "n1") => `${flow}/${node}:outputs.product.value`;
const addVersion = (type: string, basedOn: number, given = content(100), more: object = {}) => flows.browser.call(`${type}:calls.addVersion`, { version: given, basedOn, ...more });
const nodesOf = async (flow: string, which: "deployed" | "draft") => ((await flows.read(`${flow}:outputs.${which}.value`)) as { nodes: BlockNode[] }).nodes.filter(({ id }) => id !== "probe");
const give = (type: string, ...nodes: [flow: string, node: string][]) => flows.browser.call(`${type}:calls.updateNodes`, { nodes: nodes.map(([flow, node]) => ({ flow, node })) });

test("a type has a version 1, and each node of it runs by itself with its own values", async () => {
  const type = await make();
  expect(type).toBe("flow/script-types/times");
  expect(await flows.object(type)).toMatchObject({ name: "Times", type: ["flow.script-type@1"], outputs: { category: { value: "Values" }, versions: { value: [{ number: 1, inputs: [{ key: "level", name: "level" }, { key: "extra", startsWith: 1 }] }] } } });
  const flow = await flows.runFlow([typed("n1", 1, { values: { level: 2 } }), typed("n2", 1, { values: { level: 3, extra: 4 } })]);
  await flows.untilIs(product(flow), 20);
  await flows.untilIs(product(flow, "n2"), 34);
  expect(await flows.object(`${flow}/n1`)).toMatchObject({ name: "Times", type: ["flow.script.times@1"] });
});

test("a script that becomes a type, and leaves it again, keeps its values", async () => {
  const counting = content(1, { code: "function setup() { outputs.product.value = (outputs.product.value ?? 0) + 1; }" });
  const flow = await flows.runFlow([block("n1", "script", counting)]);
  await flows.untilIs(product(flow), 1);
  await make("Times", counting);
  await flows.redraw(flow, [typed("n1", 1)]);
  await flows.untilIs(product(flow), 2);
  await flows.redraw(flow, [block("n1", "script", counting)]);
  await flows.untilIs(product(flow), 3);
});

test("a node can be changed and tried alone", async () => {
  await make();
  const flow = await flows.runFlow([typed("n1", 1, { values: { level: 2 }, settings: { code: content(5).code } }), typed("n2", 1, { values: { level: 2 } })]);
  await flows.untilIs(product(flow), 10);
  await flows.untilIs(product(flow, "n2"), 20);
});

test("each new version gets the next number, and one that is based on an older one is refused unless it is meant", async () => {
  const type = await make();
  expect(await addVersion(type, 1)).toBe(2);
  expect(await addVersion(type, 2)).toBe(3);
  expect(await problemOf(addVersion(type, 2))).toContain("newer version");
  expect(await addVersion(type, 2, content(7), { evenIfNewer: true })).toBe(4);
  expect(await problemOf(addVersion(type, 4, content(1, { inputs: [input("a"), input("a")] })))).toContain("already a port");
  expect(await problemOf(flows.browser.call(`${type}:calls.addVersion`, { version: { code: 5 }, basedOn: 4 }))).toContain("Code");
  expect(await versionsOf(type)).toEqual([1, 2, 3, 4]);
});

test("a port keeps its key under another name, and a new port never gets a key that was used", async () => {
  const type = await make();
  await addVersion(type, 1, content(1, { inputs: [{ ...input("amount"), key: "level" }, input("level"), input("extra", { key: "made-up", startsWith: "wrong" })] }));
  const versions = (await flows.read(`${type}:outputs.versions.value`)) as ScriptVersion[];
  expect(versions[1]!.inputs).toEqual([{ key: "level", name: "amount", valueType: "number@1" }, { key: "level2", name: "level", valueType: "number@1" }, { key: "extra2", name: "extra", valueType: "number@1" }]);
});

test("the chosen nodes get the latest version, in what runs and in the draft, and other changes stay undeployed", async () => {
  const type = await make();
  const nodes = [theSwitch, typed("n1", 1, { values: { level: 2 } }), typed("n2", 1, { values: { level: 2 } }), theLamp];
  const flow = await flows.runFlow(nodes, linked("source.level > n1.level", "n1.product > lamp.level"), "First");
  const other = await flows.runFlow([typed("n1", 1, { values: { level: 1 } })], [], "Other");
  flows.home.switch.patch({ outputs: { level: { value: 3 } } });
  await flows.untilIs(product(flow), 30);
  await flows.browser.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes: [...nodes, block("n9", "toggle"), block("probe", "set-value")], links: linked("source.level > n1.level", "n1.product > lamp.level") } });
  const before = await flows.read(`${flow}:outputs.draftVersion.value`);
  await addVersion(type, 1, content(100, { inputs: [{ ...input("amount"), key: "level" }, { ...input("extra"), key: "extra" }], code: content(100).code.replaceAll("inputs.level", "inputs.amount") }));
  expect(await give(type, [flow, "n1"])).toEqual([]);
  await flows.untilIs(product(flow), 300);
  await flows.untilIs("home/lamp:outputs.error.value", []);
  expect(flows.asked.at(-1)).toEqual({ level: 300 });
  expect(await flows.read(product(flow, "n2"))).toBe(20);
  expect(await flows.read(product(other))).toBe(10);
  expect((await nodesOf(flow, "deployed")).map(({ id, type }) => [id, type])).toEqual([["source", undefined], ["n1", "flow.script.times@2"], ["n2", "flow.script.times@1"], ["lamp", undefined]] as never);
  expect((await nodesOf(flow, "draft")).map(({ id }) => id)).toContain("n9");
  expect((await nodesOf(flow, "draft"))[1]).toMatchObject({ type: "flow.script.times@2", values: { amount: 2 } });
  expect(await flows.read(`${flow}:outputs.draftVersion.value`)).toBe((before as number) + 1);
});

test("a disabled flow gets the version and stays disabled, and one that cannot be changed says why", async () => {
  const type = await make();
  const asleep = await flows.runFlow([typed("n1", 1)], [], "Asleep");
  await flows.browser.call(`${asleep}:calls.setDisabled`, { value: true });
  await addVersion(type, 1);
  expect(await give(type, [asleep, "n1"], ["flow/nowhere", "n1"])).toEqual([{ flow: "flow/nowhere", problem: "The flow does not exist" }]);
  expect(await nodesOf(asleep, "deployed")).toMatchObject([{ type: "flow.script.times@2" }]);
  // It had no draft, and does not get one.
  expect(await flows.read(`${asleep}:outputs.draft.value`)).toBeUndefined();
  expect(await flows.read(`${asleep}:outputs.running.value`)).toBe(false);
});

test("a type has notes, which make no new version and are there after a restart", async () => {
  const type = await make();
  expect(await flows.read(`${type}:outputs.notes.value`)).toBe("");
  await flows.browser.call(`${type}:calls.change`, { notes: "Multiplies.\n\nUsed for lamps.\n" });
  expect(await flows.object(type)).toMatchObject({ name: "Times", outputs: { notes: { value: "Multiplies.\n\nUsed for lamps." } } });
  await flows.browser.call(`${type}:calls.change`, { description: "Short" });
  await flows.restartEngine();
  expect(await flows.object(type)).toMatchObject({ description: "Short", outputs: { notes: { value: "Multiplies.\n\nUsed for lamps." } } });
  expect(await versionsOf(type)).toEqual([1]);
  expect(await problemOf(flows.browser.call(`${type}:calls.change`, { notes: "x".repeat(10_001) }))).toContain("10000");
  await flows.browser.call(`${type}:calls.change`, { notes: "" });
  expect(await flows.read(`${type}:outputs.notes.value`)).toBe("");
});

test("a type can be renamed, and is removed only when no node has it", async () => {
  const type = await make();
  await flows.browser.call(`${type}:calls.change`, { name: "Multiply", category: "Logic", description: "Multiplies" });
  expect(await flows.object(type)).toMatchObject({ id: type, name: "Multiply", description: "Multiplies", outputs: { category: { value: "Logic" } } });
  expect(await problemOf(flows.browser.call(`${type}:calls.change`, { name: " " }))).toContain("must have a name");
  const flow = await flows.runFlow([typed("n1", 1)], [], "Hall");
  expect(await problemOf(flows.browser.call(`${type}:calls.remove`))).toBe("It is used in “Hall”");
  await flows.redraw(flow, []);
  await flows.browser.call(`${type}:calls.remove`);
  expect(await flows.read(type)).toBeUndefined();
  // Another one with the name can be made.
  expect(await make()).toBe(type);
});

test("a flow with a type or a version that does not exist is refused in words", async () => {
  await make();
  const flow = (await flows.browser.call("flow/engine:calls.create", { name: "Script types" })) as string;
  // It must not be taken for the place where the types are.
  expect(flow).toBe("flow/script-types-2");
  const tryNode = async (node: BlockNode, links: DrawnLink[] = []) => problemOf(flows.browser.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes: [node], links } }).then(() => flows.browser.call(`${flow}:calls.deploy`)));
  expect(await tryNode(typed("n1", 4))).toContain('Version 4 of the script type "times" does not exist');
});

test("only an administrator can make and change types", async () => {
  const type = await make();
  const guest = await flows.hub.connect("guest", { secret: "third", onWaiting: () => void flows.browser.call("client/guest:calls.approve") });
  const refused = [
    ["flow/engine", "createScriptType", { name: "Mine", category: "Logic", version: content(1) }],
    ["flow/engine", "removeOldVersions", {}],
    [type, "addVersion", { version: content(1), basedOn: 1 }],
    [type, "updateNodes", { nodes: [] }],
    [type, "change", { name: "Mine" }],
    [type, "remove", {}],
  ] as const;
  for (const [id, call, given] of refused) expect(await problemOf(guest.call(`${id}:calls.${call}`, given as never))).toContain("needs the access level Change");
});

test("types are there after a restart, and old versions that no flow graph has are then removed", async () => {
  await flows.stop();
  const folder = await mkdtemp(`${tmpdir()}/f1-script-types-`);
  flows = await startFlows({ file: `${folder}/f1.db` });
  try {
    const type = await make();
    const flow = await flows.runFlow([typed("n1", 1, { values: { level: 2 } })]);
    for (const basedOn of [1, 2, 3]) await addVersion(type, basedOn);
    await flows.browser.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes: [typed("n1", 3)], links: [] } });
    expect(await versionsOf(type)).toEqual([1, 2, 3, 4]);
    await flows.restartAll();
    await flows.untilIs(product(flow), 20);
    await flows.untilIs(`${type}:outputs.versions.value`, ((await flows.read(`${type}:outputs.versions.value`)) as ScriptVersion[]).filter(({ number }) => number !== 2));
    expect(await versionsOf(type)).toEqual([1, 3, 4]);
    // The number of a version that is gone is not used again.
    expect(await addVersion(type, 4)).toBe(5);
  } finally {
    await flows.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    flows = await startFlows();
  }
});

test("a setting says when old versions are removed: at once, when F1 starts, or on demand with a call", async () => {
  const type = await make();
  const choose = (removeOldVersions: string) => flows.browser.patch("flow/engine", { config: { removeOldVersions } });
  const remove = () => flows.browser.call("flow/engine:calls.removeOldVersions");
  // Admin finds it by this type.
  expect(Object.keys(await flows.browser.get({ type: pluginConfiguration }))).toEqual(["flow/engine"]);
  await addVersion(type, 1);
  expect(await versionsOf(type)).toEqual([1, 2]);
  await choose("onDemand");
  await flows.restartEngine();
  await flows.settled();
  expect(await versionsOf(type)).toEqual([1, 2]);
  expect(await remove()).toBe(1);
  expect(await remove()).toBe(0);
  const flow = await flows.runFlow([typed("n1", 2)]);
  await choose("atOnce");
  await flows.settled();
  await addVersion(type, 2);
  expect(await versionsOf(type)).toEqual([2, 3]);
  await give(type, [flow, "n1"]);
  await flows.untilIs(`${type}:outputs.versions.value`, ((await flows.read(`${type}:outputs.versions.value`)) as ScriptVersion[]).filter(({ number }) => number === 3));
  expect(await versionsOf(type)).toEqual([3]);
});

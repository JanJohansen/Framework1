import { afterEach, beforeEach, expect, test } from "bun:test";
import type { BlockNode, FlowGraph } from "../src/types/flow-graph.ts";
import type { ScriptVersion } from "../src/types/script-types.ts";
import { block, linked, problemOf, startFlows, theLamp, theSwitch, type RunningFlows } from "./running-flows.ts";

// A file is read into F1: its folders, flows and script types.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());

const version = (number: number, factor = number) => ({
  number,
  madeAt: 5,
  inputs: [{ key: "level", name: "amount", valueType: "number@1" }],
  calls: [],
  outputs: [{ key: "product", name: "product", valueType: "number@1" }],
  events: [],
  code: `function setup() { outputs.product.value = inputs.amount.value * ${factor}; }`,
});
const typed = (id: string, number: number, slug = "times"): BlockNode => ({ ...block(id, "script"), type: `flow.script.${slug}@${number}`, values: { amount: 2 } });
const times = (...versions: object[]) => ({ slug: "times", name: "Times", description: "Multiplies", category: "Values", versions });
const file = (more: object = {}) => ({
  format: "f1.export",
  version: 1,
  madeAt: 1,
  tree: [{ folder: "h1", name: "Home", items: [{ flow: "flow/hall" }, { folder: "h2", name: "Empty", items: [] }] }, { flow: "flow/other" }],
  flows: [
    { id: "flow/hall", name: "Hall", drawing: { nodes: [theSwitch, typed("n1", 3), { ...theLamp, object: "gone/lamp" }], links: linked("n1.product > lamp.level") } },
    { id: "flow/other", name: "Other", drawing: { nodes: [{ id: "n1", x: 0, y: 0, object: "flow/hall/n1" }], links: [] } },
  ],
  scriptTypes: [times(version(3))],
  // A file from when the room was the only tag. A newer one has `tags`.
  objects: { "gone/lamp": { name: "Lamp", type: ["lamp@1"], room: ["Hall"], definition: { inputs: { level: { portType: "state", valueType: "number@1" } } } } },
  ...more,
});
const importFile = (given: unknown = file(), more: object = {}) => flows.browser.call("flow/engine:calls.importFile", { file: given, ...more }) as Promise<{ flows: string[] }>;
const draftOf = async (flow: string) => (await flows.read(`${flow}:outputs.draft.value`)) as FlowGraph;
const tree = () => flows.read("flow/engine:outputs.tree.value");
const versionsOf = async (type: string) => ((await flows.read(`${type}:outputs.versions.value`)) as ScriptVersion[]).map(({ number }) => number);
const typesIn = async (flow: string) => (await draftOf(flow)).nodes.flatMap((node) => ("type" in node ? [node.type] : []));

test("a new script type gets the notes of the file, and one that is here keeps its own", async () => {
  const notes = () => flows.read("flow/script-types/times:outputs.notes.value");
  await importFile(file({ scriptTypes: [{ ...times(version(3)), notes: "From the file" }] }));
  expect(await notes()).toBe("From the file");
  await flows.browser.call("flow/script-types/times:calls.change", { notes: "My own" });
  await importFile(file({ scriptTypes: [{ ...times(version(4)), notes: "Newer" }] }), { scriptTypes: { times: "version" } });
  expect(await versionsOf("flow/script-types/times")).toEqual([3, 4]);
  expect(await notes()).toBe("My own");
});

test("folders, flows and script types are made, and nothing is deployed", async () => {
  expect(await importFile()).toEqual({ flows: ["flow/hall", "flow/other"] });
  expect(await tree()).toEqual([{ folder: "h1", name: "Home", items: [{ flow: "flow/hall" }, { folder: "h2", name: "Empty", items: [] }] }, { flow: "flow/other" }]);
  expect(await flows.read("flow/hall:outputs.deployed.value")).toBeUndefined();
  // The number and the keys stay, so that a later version can be recognised.
  expect(await flows.object("flow/script-types/times")).toMatchObject({ name: "Times", description: "Multiplies", outputs: { category: { value: "Values" }, versions: { value: [version(3)] } } });
  await flows.browser.call("flow/hall:calls.deploy");
  await flows.untilIs("flow/hall/n1:outputs.product.value", 6);
});

test("a device keeps its description from the file, so that it can be drawn while it is not here", async () => {
  await importFile();
  expect((await draftOf("flow/hall")).nodes[2]).toMatchObject({ object: "gone/lamp", described: { type: ["lamp@1"], tags: { room: ["Hall"] }, definition: { inputs: { level: { valueType: "number@1" } } } } });
});

test("the flows are always new, come in the chosen folder, and refer to each other", async () => {
  await importFile();
  const inside = (await flows.browser.call("flow/engine:calls.addFolder", { name: "From a file" })) as string;
  expect(await importFile(file(), { inside })).toEqual({ flows: ["flow/hall-2", "flow/other-2"] });
  expect((await tree()) as object[]).toContainEqual({ folder: inside, name: "From a file", items: [{ folder: "h4", name: "Home", items: [{ flow: "flow/hall-2" }, { folder: "h5", name: "Empty", items: [] }] }, { flow: "flow/other-2" }] });
  expect((await draftOf("flow/other-2")).nodes[0]).toMatchObject({ object: "flow/hall-2/n1" });
  expect(await typesIn("flow/hall-2")).toEqual(["flow.script.times@3"]);
  expect(await versionsOf("flow/script-types/times")).toEqual([3]);
});

test("a type that differs gets a new version or another name, as the user chooses", async () => {
  await importFile();
  const changed = file({ scriptTypes: [times(version(3, 50))] });
  expect(await problemOf(importFile(changed))).toContain("“Times” is here already and differs");
  await importFile(changed, { scriptTypes: { times: "version" } });
  expect([await versionsOf("flow/script-types/times"), await typesIn("flow/hall-2")]).toEqual([[3, 4], ["flow.script.times@4"]]);
  // No node gets it by itself.
  expect(await typesIn("flow/hall")).toEqual(["flow.script.times@3"]);
  await importFile(file({ scriptTypes: [times(version(3, 70))] }), { scriptTypes: { times: "type" } });
  expect(await typesIn("flow/hall-3")).toEqual(["flow.script.times-2@3"]);
  expect(await flows.object("flow/script-types/times-2")).toMatchObject({ name: "Times 2" });
});

test("only script types can be imported, and a flow without its type is imported all the same", async () => {
  expect(await importFile(file({ tree: [], flows: [] }))).toEqual({ flows: [] });
  expect(await versionsOf("flow/script-types/times")).toEqual([3]);
  await importFile(file({ scriptTypes: [], flows: [{ id: "flow/x", name: "X", drawing: { nodes: [typed("n1", 8, "unknown")], links: [] } }], tree: [] }));
  expect(await typesIn("flow/x")).toEqual(["flow.script.unknown@8"]);
});

test("a file with something wrong in it leaves nothing behind, and only an administrator can import", async () => {
  const { flows: drawn } = file();
  expect(await problemOf(importFile(file({ flows: [drawn[0], { id: "flow/other", name: "Other", drawing: { nodes: 5 } }] })))).toContain('The flow "Other"');
  expect(await problemOf(importFile(file(), { inside: "h9" }))).toContain("no folder");
  expect(await tree()).toEqual([]);
  expect(await flows.read("flow/script-types/times")).toBeUndefined();
  const guest = await flows.hub.connect("guest", { secret: "third", onWaiting: () => void flows.browser.call("client/guest:calls.approve") });
  expect(await problemOf(guest.call("flow/engine:calls.importFile", { file: file() } as never))).toContain("needs the access level Change");
});

import { expect, test } from "bun:test";
import type { BlockNode, FlowGraph } from "../src/types/flow-graph.ts";
import { changeType } from "../src/types/change-type.ts";
import { contentFrom, findBlockTypeIn, isChangedFrom, readVersionName, type ScriptType, type ScriptVersion, type TypePort } from "../src/types/script-types.ts";
import { usesOf } from "../src/types/type-uses.ts";

// What happens to a flow graph when a node gets another version of its type, or becomes one, or leaves it.
const port = (key: string, name = key, more: object = {}): TypePort => ({ key, name, valueType: "number@1", ...more });
const version = (number: number, more: Partial<ScriptVersion>): ScriptVersion => ({ number, madeAt: 0, inputs: [], calls: [], outputs: [], events: [], code: `// ${number}`, ...more });
const light: ScriptType = {
  id: "flow/script-types/light",
  name: "Light",
  description: "",
  notes: "",
  category: "Script",
  versions: [
    version(1, { inputs: [port("motion"), port("minutes", "minutes", { startsWith: 5 }), port("old")], outputs: [port("level")] }),
    version(2, { inputs: [port("motion", "movement"), port("minutes", "minutes", { startsWith: 9 }), port("lowest", "lowest", { startsWith: 15 })], outputs: [port("level", "brightness")] }),
  ],
};
const find = findBlockTypeIn(new Map([["light", light]]));
const end = (text: string) => ({ node: text.slice(0, text.indexOf(".")), port: text.slice(text.indexOf(".") + 1) });
const link = (id: string, from: string, to: string) => ({ id, from: end(from), to: end(to) });
const drawn = (more: Partial<BlockNode> = {}): FlowGraph => ({
  nodes: [{ id: "n1", x: 0, y: 0, type: "flow.script.light@1", settings: {}, ...more }, { id: "lamp", x: 0, y: 0, object: "home/lamp" }],
  links: [link("l1", "lamp.outputs.on", "n1.inputs.motion"), link("l2", "lamp.outputs.on", "n1.inputs.old"), link("l3", "n1.outputs.level", "lamp.inputs.level"), link("l4", "n1.outputs.log", "lamp.inputs.text")],
});
const endsOf = ({ links }: FlowGraph) => links.map(({ from, to }) => `${from.port} > ${to.port}`);
const nodeIn = ({ nodes }: FlowGraph) => nodes[0] as BlockNode;

test("the name of a type says which version it is", () => {
  expect(readVersionName("flow.script.room-light-2@13")).toEqual({ slug: "room-light-2", number: 13 });
  expect(readVersionName("flow.script@1")).toBeUndefined();
  expect(find("flow.script.light@1")).toMatchObject({ title: "Light", startsWithValues: { minutes: 5 } });
  expect(find("flow.script.light@7")).toBeUndefined();
  expect(find("flow.toggle@1")).toMatchObject({ title: "Toggle" });
});

test("another version keeps the links and default values of ports with other names, and those of ports that are gone are lost", () => {
  const { flowGraph, lost } = changeType(drawn({ values: { motion: 1, minutes: 30, old: 2 } }), "n1", "flow.script.light@2", {}, find);
  expect(endsOf(flowGraph)).toEqual(["outputs.on > inputs.movement", "outputs.brightness > inputs.level", "outputs.log > inputs.text"]);
  expect(lost.map(({ id }) => id)).toEqual(["l2"]);
  // An input that is new comes with the value of the type, and the others keep what the user has chosen for this place.
  expect(nodeIn(flowGraph)).toMatchObject({ type: "flow.script.light@2", settings: {}, values: { movement: 1, minutes: 30, lowest: 15 } });
  const back = changeType(flowGraph, "n1", "flow.script.light@1", {}, find);
  expect(endsOf(back.flowGraph)).toEqual(["outputs.on > inputs.motion", "outputs.level > inputs.level", "outputs.log > inputs.text"]);
});

test("discarding the changes of a node brings its links back to the names of its version", () => {
  const settings = { inputs: [{ ...port("motion"), name: "moved" }, { name: "extra", valueType: "number@1" }] };
  const changed = { ...drawn({ settings }), links: [link("l1", "lamp.outputs.on", "n1.inputs.moved"), link("l2", "lamp.outputs.on", "n1.inputs.extra")] };
  expect(isChangedFrom(nodeIn(changed), find)).toBe(true);
  const { flowGraph, lost } = changeType(changed, "n1", "flow.script.light@1", {}, find);
  expect(endsOf(flowGraph)).toEqual(["outputs.on > inputs.motion"]);
  expect(lost).toHaveLength(1);
  expect(isChangedFrom(nodeIn(flowGraph), find)).toBe(false);
});

test("when the version that a node had is gone, its ports are found by their names", () => {
  const { flowGraph } = changeType(drawn({ type: "flow.script.light@0" }), "n1", "flow.script.light@1", {}, find);
  expect(endsOf(flowGraph)).toEqual(endsOf(drawn()));
});

test("what a new version is made of keeps the keys, and the values that new nodes begin with", () => {
  const settings = { inputs: [port("motion", "moved"), port("minutes", "minutes", { startsWith: 5 }), { name: "extra", valueType: "number@1" }], code: "// new" };
  const node = nodeIn(drawn({ settings, values: { minutes: 30, extra: 7 } }));
  // What is the same everywhere is not changed by accident with what was chosen for one place.
  expect(contentFrom(node, find, false).inputs).toEqual([port("motion", "moved"), port("minutes", "minutes", { startsWith: 5 }), { name: "extra", valueType: "number@1", startsWith: 7 }] as never);
  expect(contentFrom(node, find, true).inputs[1]).toMatchObject({ startsWith: 30 });
  expect(contentFrom(node, find, false)).toMatchObject({ code: "// new", outputs: [{ key: "level" }] });
});

test("all nodes with a type are found, with the versions that they run and have in the draft", () => {
  const second = { ...drawn({ type: "flow.script.light@2", name: "Hall" }), links: [] };
  const flows = [
    { id: "flow/a", name: "A", deployed: drawn(), draft: second },
    { id: "flow/b", name: "B", deployed: drawn({ settings: { code: "// tried" } }) },
    { id: "flow/c", name: "C", draft: { nodes: [], links: [] } },
  ];
  expect(usesOf(light, flows, find)).toEqual([
    { flow: "flow/a", flowName: "A", node: "n1", nodeName: "Hall", deployed: 1, draft: 2, isBehind: true, isChanged: false, lost: ["old"] },
    { flow: "flow/b", flowName: "B", node: "n1", nodeName: "Light", deployed: 1, isBehind: true, isChanged: true, lost: ["old"] },
  ]);
  // One that was changed into what the latest version is has nothing to lose.
  const same = { inputs: light.versions[1]!.inputs, outputs: light.versions[1]!.outputs, code: "// 2" };
  expect(usesOf(light, [{ id: "flow/d", name: "D", deployed: { ...drawn({ settings: same }), links: [] } }], find)[0]).toMatchObject({ isChanged: false, lost: [] });
});

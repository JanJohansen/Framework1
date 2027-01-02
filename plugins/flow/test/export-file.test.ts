import { expect, test } from "bun:test";
import { exportedParts, linkedObjects, readExportFile, type Exportable, type ExportFile } from "../src/types/export-file.ts";
import type { FlowGraph, DrawnNode } from "../src/types/flow-graph.ts";
import type { FlowTree } from "../src/types/flow-tree.ts";
import { planScriptTypes } from "../src/types/import-plan.ts";
import type { ScriptType, ScriptVersion } from "../src/types/script-types.ts";

// What is put in a file, and what a file must be to be read.
const version = (number: number, code = `// ${number}`): ScriptVersion => ({ number, madeAt: 5, inputs: [{ key: "a", name: "a", valueType: "number@1" }], calls: [], outputs: [], events: [], code });
const type = (slug: string, ...versions: ScriptVersion[]): ScriptType => ({ id: `flow/script-types/${slug}`, name: slug.toUpperCase(), description: "", notes: "", category: "Lights", versions });
const typeNode = (id: string, name: string): DrawnNode => ({ id, x: 0, y: 0, type: `flow.script.${name}`, settings: {} });
const lamp: DrawnNode = { id: "lamp", x: 0, y: 0, object: "home/lamp", name: "Lamp" };
const flowGraph = (...nodes: DrawnNode[]): FlowGraph => ({ nodes, links: [] });

const flows: Exportable["flows"] = new Map<string, { name: string; deployed?: FlowGraph; draft?: FlowGraph }>([
  ["flow/a", { name: "A", deployed: flowGraph(typeNode("n1", "x@1")), draft: flowGraph(typeNode("n1", "x@2")) }],
  ["flow/b", { name: "B", deployed: { nodes: [lamp, typeNode("n1", "y@1")], links: [{ id: "l1", from: { node: "n1", port: "outputs.on" }, to: { node: "lamp", port: "inputs.on" } }] } }],
  ["flow/c", { name: "C" }],
]);
const tree: FlowTree = [{ flow: "flow/a" }, { folder: "h1", name: "Home", items: [{ folder: "h2", name: "Office", items: [{ flow: "flow/b" }] }, { flow: "flow/c" }] }];
const types = new Map([["x", type("x", version(1), version(2), version(3))], ["y", type("y", version(1))], ["z", type("z", version(4), version(5))]]);
const all = { tree, flows, types };
const versionsIn = ({ scriptTypes }: Pick<ExportFile, "scriptTypes">) => scriptTypes.map(({ slug, versions }) => `${slug} ${versions.map(({ number }) => number)}`);

test("a flow is exported as it is seen in the editor, with the versions that it uses", () => {
  const parts = exportedParts({ what: "flow", flow: "flow/a" }, all, true);
  expect(parts).toMatchObject({ tree: [{ flow: "flow/a" }], flows: [{ id: "flow/a", name: "A", drawing: { nodes: [{ type: "flow.script.x@2" }] } }] });
  expect(versionsIn(parts)).toEqual(["x 2"]);
  expect(exportedParts({ what: "flow", flow: "flow/a" }, all, false).scriptTypes).toEqual([]);
});

test("a folder has all flows in it, a type its latest version, and a backup everything", () => {
  const folder = exportedParts({ what: "folder", folder: "h1" }, all, true);
  expect(folder.tree).toEqual([tree[1]!]);
  expect([folder.flows.map(({ name }) => name), versionsIn(folder)]).toEqual([["B", "C"], ["y 1"]]);
  const one = exportedParts({ what: "type", slug: "z" }, all, true);
  expect([one.flows, one.tree, versionsIn(one)]).toEqual([[], [], ["z 5"]]);
  const backup = exportedParts({ what: "everything" }, all, true);
  expect([backup.tree, backup.flows.length, versionsIn(backup)]).toEqual([tree, 3, ["x 1,2,3", "y 1", "z 4,5"]]);
});

const withLast: Exportable["flows"] = new Map([...flows, ["flow/c", { name: "C", draft: flowGraph({ id: "n5", x: 0, y: 0, object: "flow/a/n1" }, { ...lamp, id: "n9" }) }]]);
test("what the flows use that exists without them is found, with the ports that have links", () => {
  const parts = exportedParts({ what: "everything" }, { ...all, flows: withLast }, true);
  // A block of another flow in the file comes with that flow.
  expect([...linkedObjects(parts.flows)]).toEqual([["home/lamp", { name: "Lamp", ports: new Set(["inputs.on"]) }]]);
});

const file = (more: object = {}): unknown => JSON.parse(JSON.stringify({ format: "f1.export", version: 1, madeAt: 1, ...exportedParts({ what: "everything" }, all, true), objects: { "home/lamp": { name: "Lamp", type: ["lamp@1"], definition: { inputs: { on: { portType: "state", valueType: "boolean@1" } } } } }, ...more }));
const problemWith = (more: object) => {
  try {
    readExportFile(file(more));
    return "nothing";
  } catch (error) {
    return (error as Error).message;
  }
};

test("the notes of a script type are in the file, and a file from before there were notes can be read", () => {
  const noted = { ...type("x", version(1)), notes: "How it works" };
  const { scriptTypes } = exportedParts({ what: "type", slug: "x" }, { ...all, types: new Map([["x", noted]]) }, true);
  expect(scriptTypes[0]!.notes).toBe("How it works");
  expect(readExportFile(file({ scriptTypes })).scriptTypes).toEqual(scriptTypes as never);
  const { notes, ...older } = scriptTypes[0]!;
  expect(readExportFile(file({ scriptTypes: [older] })).scriptTypes).toEqual([older] as never);
});

test("a file is read as it was written, and flows that the tree leaves out come last", () => {
  expect(readExportFile(file())).toEqual(file() as never);
  expect(readExportFile(file({ tree: [{ flow: "flow/c" }, { flow: "flow/gone" }] })).tree).toEqual([{ flow: "flow/c" }, { flow: "flow/a" }, { flow: "flow/b" }]);
});

test("a default value that does not fit its port is left out", () => {
  const input = { key: "a", name: "a", valueType: "number@1" };
  const startsWith = (given: unknown) => readExportFile(file({ scriptTypes: [{ slug: "x", name: "X", versions: [{ ...version(1), inputs: [{ ...input, startsWith: given }] }] }] })).scriptTypes[0]!.versions[0]!.inputs[0];
  expect([startsWith(5), startsWith("five")]).toEqual([{ ...input, startsWith: 5 }, input]);
});

test("a file that is not one, is newer or has something wrong is refused in words", () => {
  expect(() => readExportFile("text")).toThrow("not a file that F1 has exported");
  expect(problemWith({ format: "other" })).toContain("not a file that F1 has exported");
  expect(problemWith({ version: 2 })).toContain("newer version of F1");
  expect(problemWith({ flows: [{ id: "flow/a", name: "A", drawing: { nodes: [{ id: "n1" }], links: [] } }] })).toBe('The flow "A": The node "n1" has no place');
  expect(problemWith({ flows: [{ id: "flow/a", name: " ", drawing: flowGraph() }] })).toContain("must have a name");
  expect(problemWith({ flows: [{ id: "flow/a", name: "A", drawing: flowGraph() }, { id: "flow/a", name: "B", drawing: flowGraph() }] })).toContain("twice");
  expect(problemWith({ scriptTypes: [{ slug: "x", name: "X", versions: [] }] })).toContain("no versions");
  expect(problemWith({ scriptTypes: [{ slug: "X y", name: "X", versions: [version(1)] }] })).toContain("cannot be used");
  expect(problemWith({ scriptTypes: [{ slug: "x", name: "X", versions: [version(2), version(1)] }] })).toContain("in order");
  expect(problemWith({ scriptTypes: [{ slug: "x", name: "X", versions: [{ ...version(1), code: 5 }] }] })).toContain("Code");
  expect(problemWith({ scriptTypes: [{ slug: "x", name: "X", versions: [{ ...version(1), inputs: [{ key: "a", name: "a", valueType: "number@1" }, { key: "a", name: "b", valueType: "number@1" }] }] }] })).toContain("same key");
  expect(problemWith({ tree: [{ folder: "h1", name: "Home" }] })).toContain("folders");
  expect(problemWith({ objects: { "home/lamp": { name: 5 } } })).toContain("home/lamp");
});

test("a script type is new, the same, or different from the one here", () => {
  const read = (...given: ScriptType[]) => given.map(({ id, ...rest }) => ({ slug: id.split("/").at(-1)!, ...rest }));
  const planned = (...given: ScriptType[]) => planScriptTypes(read(...given), types).map(({ state, here, same }) => [state, here?.name, Object.fromEntries(same)]);
  expect(planned(type("new", version(1)))).toEqual([["new", undefined, {}]]);
  // Under another number is good enough, but the same number is better.
  expect(planned(type("x", version(7, "// 2")))).toEqual([["same", "X", { 7: 2 }]]);
  expect(planned(type("x", version(1), version(2, "changed")))).toEqual([["different", "X", { 1: 1 }]]);
  // It can have got another ID there.
  expect(planned({ ...type("x-2", version(1)), name: "x " })).toEqual([["same", "X", { 1: 1 }]]);
});

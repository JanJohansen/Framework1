import { expect, test } from "bun:test";
import { typeNamesIn } from "@f1/sdk";
import type { FlowGraph, DrawnNode } from "../src/types/flow-graph.ts";
import { takesOnlyOne, viewOf } from "../src/ui/node-view.ts";
import { fittingPorts, replaceInFlows, replaceObject, type Ports } from "../src/ui/replace-object.ts";
import { sortedCandidates, suggestedObject } from "../src/ui/candidates.ts";
import { fileNameFrom } from "../src/ui/texts.ts";

// A device in a flow graph is replaced by another one, and its links follow.
const state = (valueType = "boolean@1", more: object = {}) => ({ portType: "state", valueType, ...more }) as const;
const event = (valueType?: string) => ({ portType: "event", ...(valueType && { valueType }) }) as const;
const end = (text: string) => ({ node: text.slice(0, text.indexOf(".")), port: text.slice(text.indexOf(".") + 1) });
const linked = (...links: string[]) => links.map((text, place) => ({ id: `l${place + 1}`, from: end(text.split(" > ")[0]!), to: end(text.split(" > ")[1]!) }));
const written = ({ links }: FlowGraph) => links.map(({ from, to }) => `${from.node}.${from.port} > ${to.node}.${to.port}`);

const definitions: Record<string, Ports> = {
  "home/switch": { outputs: { on: state(), level: state("number@1"), pressed: event(), said: event("string@1") } },
  "home/old": { inputs: { on: state(), "old_lamp-brightness": state("number@1") }, outputs: { on: state() }, calls: { blink: {} } },
};
const switched: DrawnNode = { id: "s", x: 0, y: 0, object: "home/switch" };
const old = (id = "o", more: object = {}): DrawnNode => ({ id, x: 40, y: 80, object: "home/old", name: "Old lamp", ...more });
const definitionOf = (node: DrawnNode) => ("object" in node ? definitions[node.object] : undefined);
const replaced = (definition: Ports, links: string[], nodes: DrawnNode[] = [switched, old()], ids = ["o"]) =>
  replaceObject({ nodes, links: linked(...links) }, new Set(ids), { object: "home/new", name: "New lamp", definition }, definitionOf);

test("links go to the ports with the same names, and the node stays where it is", () => {
  const { flowGraph, left } = replaced(definitions["home/old"]!, ["s.outputs.on > o.inputs.on", "s.outputs.pressed > o.calls.blink", "o.outputs.on > s.inputs.x"]);
  expect(flowGraph.nodes[1]).toEqual({ id: "o", x: 40, y: 80, object: "home/new", name: "New lamp" });
  expect(written(flowGraph)).toEqual(["s.outputs.on > o.inputs.on", "s.outputs.pressed > o.calls.blink", "o.outputs.on > s.inputs.x"]);
  expect(left).toEqual([]);
});

test("a link goes to a port that is called the same, or else to the only one that fits", () => {
  const { flowGraph, left } = replaced({ inputs: { power: state(), "new_lamp-brightness": state("number@1"), "new_lamp-warmth": state("number@1") } }, ["s.outputs.on > o.inputs.on", "s.outputs.level > o.inputs.old_lamp-brightness"]);
  expect(written(flowGraph)).toEqual(["s.outputs.on > o.inputs.power", "s.outputs.level > o.inputs.new_lamp-brightness"]);
  expect(left).toEqual([]);
});

test("a link that finds no port, or several, stays as it is", () => {
  const { flowGraph, left } = replaced({ inputs: { a: state(), b: state(), on: state("string@1") } }, ["s.outputs.on > o.inputs.on", "s.outputs.level > o.inputs.old_lamp-brightness"]);
  expect(written(flowGraph)).toEqual(["s.outputs.on > o.inputs.on", "s.outputs.level > o.inputs.old_lamp-brightness"]);
  expect(left.map(({ id }) => id)).toEqual(["l1", "l2"]);
});

test("two states never end at the same input, but events do", () => {
  const only = { inputs: { on: state() } };
  const states = replaced(only, ["s.outputs.on > o.inputs.other", "s.outputs.on > o.inputs.on"]);
  expect([written(states.flowGraph), states.left.map(({ id }) => id)]).toEqual([["s.outputs.on > o.inputs.other", "s.outputs.on > o.inputs.on"], ["l1"]]);
  const words = replaced({ inputs: { text: state("string@1") } }, ["s.outputs.said > o.inputs.first", "s.outputs.said > o.inputs.second"]);
  expect(written(words.flowGraph)).toEqual(["s.outputs.said > o.inputs.text", "s.outputs.said > o.inputs.text"]);
});

test("without knowing the other end, a port of the same type is found from what the old device had", () => {
  const { flowGraph } = replaced({ inputs: { power: state(), level: state("number@1") } }, ["gone.outputs.x > o.inputs.on"], [old(), { id: "gone", x: 0, y: 0, object: "home/gone" }]);
  expect(written(flowGraph)).toEqual(["gone.outputs.x > o.inputs.power"]);
});

test("several nodes are replaced together, others are left alone, and what the user wants to see stays where the new one has it", () => {
  const { flowGraph } = replaced(definitions["home/old"]!, ["o.outputs.on > p.inputs.on"], [old("o", { shown: ["outputs.on", "outputs.power"], described: { type: [], definition: {} } }), old("p"), old("q")], ["o", "p"]);
  expect(flowGraph.nodes.map((node) => "object" in node && node.object)).toEqual(["home/new", "home/new", "home/old"]);
  expect(flowGraph.nodes[0]).toEqual({ id: "o", x: 40, y: 80, object: "home/new", name: "New lamp", shown: ["outputs.on"] });
});

test("the ports that an end of a link can be moved to are those that fit the other end", () => {
  const definition: Ports = { inputs: { on: state(), dimmed: state(), level: state("number@1") }, outputs: { on: state() }, calls: { blink: {} } };
  const fitting = (from: string, isTaken?: (address: string) => boolean) => fittingPorts(definition, "input", definitions["home/switch"]!.outputs![from]!, undefined, isTaken).map(({ address }) => address);
  expect(fitting("on")).toEqual(["inputs.on", "inputs.dimmed"]);
  expect(fitting("on", (address) => address === "inputs.on")).toEqual(["inputs.dimmed"]);
  expect(fitting("pressed")).toEqual(["calls.blink"]);
});

test("a device that is gone is drawn from what the flow graph says about it", () => {
  const described = { type: ["light@1"], tags: { room: ["Hall"] }, definition: { inputs: { "x-warmth": state("number@1", { name: "Warmth of the light" }) } } };
  const node = old("o", { described });
  const view = viewOf(node, { nodes: [node], links: linked("s.outputs.level > o.inputs.x-warmth") }, { isLoaded: true, mainPorts: new Set(), groupBy: "room" }, false);
  expect(view).toMatchObject({ title: "Old lamp", subtitle: "Hall", inputs: [{ label: "Warmth of the light", valueType: "number@1" }], problem: expect.stringContaining("does not exist right now") });
});

test("those of the same type come first, and among them those with the same name and room", () => {
  const object = (name: string, type: string[], room?: string) => ({ id: `home/${name}`, name, type, owner: "home", ...(room && { tags: { room: [room] } }) });
  const objects = [object("Oven", ["oven@1", "device@1"]), object("Ceiling", ["light@1", "device@1"], "Hall"), object("Desk", ["light@1", "device@1"], "Office"), object("Floor", ["light@1", "dimmable@1", "device@1"], "Hall")];
  const wanted = { type: ["light@1", "dimmable@1", "device@1"], name: "desk", tags: { room: ["Hall"] } };
  const names = (search = "", type = wanted.type) => sortedCandidates(objects, { ...wanted, type }, search, { typeNames: typeNamesIn(() => undefined), groupBy: "room" }).map(({ name, isSameType }) => `${name}${isSameType ? "" : " (other)"}`);
  expect(names()).toEqual(["Desk", "Floor", "Ceiling", "Oven (other)"]);
  expect(names("hall")).toEqual(["Floor", "Ceiling"]);
  // Nothing is known about the type of one that was gone already.
  expect(names("", [])).toEqual(["Desk (other)", "Ceiling (other)", "Floor (other)", "Oven (other)"]);
});

test("several devices are replaced in all flows of a file, also when they are linked to each other", () => {
  const flow = { name: "Hall", flowGraph: { nodes: [switched, old()], links: linked("s.outputs.on > o.inputs.on", "s.outputs.level > o.inputs.old_lamp-brightness") } };
  const replacements = new Map([
    ["home/switch", { object: "here/switch", definition: { outputs: { held: state(), level: state("number@1") } } }],
    ["home/old", { object: "here/lamp", definition: { inputs: { power: state() } } }],
  ]);
  const { flows, left } = replaceInFlows([flow, { name: "Empty", flowGraph: { nodes: [], links: [] } }], replacements, definitionOf);
  expect(flows[0]!.flowGraph.nodes.map((node) => "object" in node && node.object)).toEqual(["here/switch", "here/lamp"]);
  expect(written(flows[0]!.flowGraph)).toEqual(["s.outputs.held > o.inputs.power", "s.outputs.level > o.inputs.old_lamp-brightness"]);
  expect([left, flows[1]!.name]).toEqual([1, "Empty"]);
});

test("one with the same name and type is suggested, and of two the one with the most tags in common", () => {
  const object = (id: string, name: string, type: string) => ({ id, name, type: [type], owner: "home" });
  const wanted = { type: ["light@1"], name: "Desk" };
  expect(suggestedObject([object("a", "desk", "light@1"), object("b", "Desk", "plug@1")], wanted)).toBe("a");
  expect(suggestedObject([object("a", "Desk", "light@1"), object("b", "Desk", "light@1")], wanted)).toBeUndefined();
  const tagged = (id: string, tags: Record<string, string[]>) => ({ ...object(id, "Desk", "light@1"), tags });
  const objects = [tagged("a", { room: ["Hall"], project: ["Website"] }), tagged("b", { room: ["Hall"], project: ["App"] }), tagged("c", { room: ["Attic"] })];
  expect(suggestedObject(objects, { ...wanted, tags: { room: ["Hall"], project: ["App"] } })).toBe("b");
  expect(suggestedObject(objects, { ...wanted, tags: { room: ["Hall"] } })).toBeUndefined();
});

test("a file gets a name that every computer can have", () => {
  expect([fileNameFrom("Hall: on/off?"), fileNameFrom(" ... "), fileNameFrom("Køkken")]).toEqual(["Hall on off", "flow", "Køkken"]);
});

test("a stream moves only to an input that takes streams and that nothing is linked to", () => {
  const stream = (audio: string) => ({ portType: "stream", valueType: { type: "audio@1", formats: [{ audio }] } }) as const;
  const speaker: Ports = { inputs: { left: stream("pcm-s16"), right: stream("pcm-s16"), file: stream("mp3"), volume: state("number@1") } };
  const addresses = (taken: string[]) => fittingPorts(speaker, "input", stream("pcm-s16"), undefined, (address) => taken.includes(address)).map(({ address }) => address);
  expect(addresses([])).toEqual(["inputs.left", "inputs.right"]);
  expect(addresses(["inputs.left"])).toEqual(["inputs.right"]);
});

test("an input that accepts several senders takes a stream also when others are linked to it", () => {
  const stream = (more: object = {}) => ({ portType: "stream", valueType: "audio@1", ...more }) as const;
  const speaker: Ports = { inputs: { sound: stream({ severalSenders: true }), single: stream() } };
  expect(fittingPorts(speaker, "input", stream(), undefined, () => true).map(({ address }) => address)).toEqual(["inputs.sound"]);
  expect([takesOnlyOne("stream", speaker.inputs!.sound), takesOnlyOne("stream", speaker.inputs!.single), takesOnlyOne("state", state()), takesOnlyOne("event", state())]).toEqual([false, true, true, false]);
  // Two streams that go to one input still do so when its object is replaced.
  const sources: DrawnNode[] = ["a", "b"].map((id) => ({ id, x: 0, y: 0, object: `home/${id}` }));
  const { left, flowGraph } = replaceObject({ nodes: [...sources, old()], links: linked("a.outputs.sound > o.inputs.sound", "b.outputs.sound > o.inputs.sound") }, new Set(["o"]), { object: "home/new", definition: { inputs: { announcement: stream({ severalSenders: true }) } } }, (node) => (node.id === "o" ? speaker : { outputs: { sound: stream() } }));
  expect(left).toEqual([]);
  expect(written(flowGraph)).toEqual(["a.outputs.sound > o.inputs.announcement", "b.outputs.sound > o.inputs.announcement"]);
});

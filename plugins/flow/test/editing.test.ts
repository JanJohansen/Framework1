import { expect, test } from "bun:test";
import { typeNamesIn, type LiveObject } from "@f1/sdk";
import { problemWithPortName } from "../src/types/block-types.ts";
import { changeType } from "../src/types/change-type.ts";
import { replaceObject } from "../src/ui/replace-object.ts";
import { isSameFlow, readDrawing, type DrawnNode, type Drawing } from "../src/types/drawing.ts";
import { addLink, addNode, grid, changeSetting, changeValue, copyParts, freeId, moveNodes, pasteParts, removeParts, resizeNode, showPort, hideUnlinked } from "../src/ui/edit-drawing.ts";
import { boxBetween, freePlace, overlaps, showingAll, toDrawing, zoomed } from "../src/ui/geometry.ts";
import { headerHeight, rowHeight } from "../src/types/node-size.ts";
import { genericLayout, placeOfPort, viewOf, type KnownObject } from "../src/ui/node-view.ts";
import { createUndo } from "../src/ui/undo.ts";
import { blockGroups, groupingsFor, objectGroups, usualGrouping, type Grouping } from "../src/ui/palette.ts";
import { examplesFor, insertExample } from "../src/ui/script-help.ts";
import { findBlockTypeIn } from "../src/types/script-types.ts";
import { exactDurationText, valueText } from "@f1/sdk";
import { defaultValueFrom, defaultValueText, splitDuration } from "../src/ui/value-text.ts";

// What the editor works out without a page.
const node = (id: string, x = 0, y = 0): DrawnNode => ({ id, x, y, type: "flow.toggle@1", settings: {} });
const lamp = (more: object = {}): DrawnNode => ({ id: "lamp", x: 100, y: 0, object: "home/lamp", ...more });
const end = (text: string) => ({ node: text.slice(0, text.indexOf(".")), port: text.slice(text.indexOf(".") + 1) });
const link = (id: string, from: string, to: string) => ({ id, from: end(from), to: end(to) });
const drawing: Drawing = { nodes: [node("n1"), node("n2", 50), lamp()], links: [link("l1", "n1.outputs.on", "lamp.inputs.on")] };

test("a new node gets a free ID and a place on the grid", () => {
  const { drawing: changed, id } = addNode(drawing, { x: 13, y: 26, type: "flow.delay@1", settings: {} });
  expect(id).toBe("n3");
  expect(changed.nodes.at(-1)).toEqual({ id: "n3", x: 20, y: 20, type: "flow.delay@1", settings: {} });
  expect(freeId({ nodes: [], links: [] }, "l")).toBe("l1");
});

test("an input that follows a state follows the new one instead, but takes any number of events", () => {
  const byState = (each: { from: { port: string } }) => each.from.port === "outputs.on";
  const replaced = addLink(drawing, end("n2.outputs.on"), end("lamp.inputs.on"), true, byState);
  expect(replaced.links.map(({ from }) => from.node)).toEqual(["n2"]);
  const added = addLink(drawing, end("n2.outputs.sent"), end("lamp.inputs.on"), false, byState);
  expect(added.links).toHaveLength(2);
  expect(addLink(added, end("n2.outputs.sent"), end("lamp.inputs.on"), false, byState)).toBe(added);
});

test("nodes are moved together, and the links of a node are removed with it", () => {
  expect(moveNodes(drawing, new Set(["n1", "n2"]), 14, 6).nodes.map(({ x, y }) => [x, y])).toEqual([[20, 0], [60, 0], [100, 0]]);
  expect(removeParts(drawing, new Set(["n1"]))).toMatchObject({ nodes: [{ id: "n2" }, { id: "lamp" }], links: [] });
  expect(removeParts(drawing, new Set(["l1"])).nodes).toHaveLength(3);
});

test("a node is resized in steps of the grid, only as far as it was dragged, and gets the size that it has by itself back", () => {
  const sizeOf = (changed: Drawing) => { const { width, height } = changed.nodes[0]!; return { width, height }; };
  const wider = resizeNode(drawing, "n1", { width: 329 });
  expect(sizeOf(wider)).toEqual({ width: 320, height: undefined });
  expect(sizeOf(resizeNode(wider, "n1", { height: 171 }))).toEqual({ width: 320, height: 180 });
  expect(resizeNode(wider, "n1", undefined).nodes[0]).toEqual(drawing.nodes[0]!);
  expect(resizeNode(drawing, "n1", { width: 0 }).nodes[0]!.width).toBe(20);
});

test("a node has the size that it was given, but is never smaller than what is in it", () => {
  const sizeOf = (more: object) => { const { width, height, least } = viewOf({ ...node("n1"), ...more }, drawing, undefined, false); return { width, height, least }; };
  const own = sizeOf({});
  expect([own.width % grid, own.height % grid]).toEqual([0, 0]);
  expect(sizeOf({ width: 400, height: 300 })).toEqual({ width: 400, height: 300, least: own.least });
  expect(sizeOf({ width: 20, height: 20 })).toEqual(own);
});

test("a drawing with sizes that are no numbers is refused, and the size makes no other flow", () => {
  const sized = { nodes: [{ ...node("n1"), width: 300, height: 200, look: "generic" }], links: [] };
  expect(readDrawing(sized)).toEqual(sized as Drawing);
  expect(isSameFlow(sized as Drawing, { nodes: [node("n1")], links: [] })).toBe(true);
  expect(() => readDrawing({ nodes: [{ ...node("n1"), width: "wide" }], links: [] })).toThrow("size");
});

test("what is copied is put in with new IDs and the links between it", () => {
  const { drawing: pasted, ids } = pasteParts(drawing, copyParts(drawing, new Set(["n1", "lamp"])), 40);
  expect(ids).toEqual(["n3", "n4"]);
  expect(pasted.nodes.slice(3)).toMatchObject([{ id: "n3", x: 40, y: 40 }, { id: "n4", x: 140, object: "home/lamp" }]);
  expect(pasted.links[1]).toEqual(link("l2", "n3.outputs.on", "n4.inputs.on"));
  expect(copyParts(drawing, new Set(["n1"])).links).toEqual([]);
});

const layout = (more: object) => ({ hasHeading: true, marksOnly: false, hasBody: false, removed: [], minWidth: 0, minHeight: 0, ...more });

test("a look can remove the heading and the ports, but not one that has a link", () => {
  const button = { id: "n1", x: 0, y: 0, type: "flow.button@2", settings: {} };
  const alone = viewOf(button, { nodes: [], links: [] }, undefined, false, undefined, layout({ hasHeading: false, marksOnly: true, removed: ["inputs", "calls"], minWidth: 120, minHeight: 60 }));
  expect(alone).toMatchObject({ inputs: [], width: 120, height: 60, bodyTop: 0, bodyHeight: 60 });
  expect(["outputs.pressed", "outputs.clicked"].map((each) => placeOfPort(alone, each))).toEqual([{ x: 120, y: 15 }, { x: 120, y: 45 }]);
  const pressed = viewOf(button, { nodes: [], links: [link("l1", "n2.outputs.sent", "n1.calls.press")] }, undefined, false, undefined, layout({ removed: ["inputs", "calls"] }));
  expect(pressed.inputs.map(({ address }) => address)).toEqual(["calls.press"]);
});

test("a body is below the ports and has the space that is left", () => {
  const compare = { id: "n1", x: 0, y: 0, height: 400, type: "flow.compare@1", settings: {} };
  const view = viewOf(compare, { nodes: [], links: [] }, undefined, false, undefined, layout({ minHeight: 100, removed: ["outputs.matched", "outputs.notMatched"] }));
  expect(view.outputs).toHaveLength(3);
  expect([view.bodyTop, view.bodyHeight]).toEqual([headerHeight + 3 * rowHeight, 400 - headerHeight - 3 * rowHeight]);
  expect(view.least.height).toBeLessThan(400);
});

test("undo goes back a step at a time, and quick changes of the same thing are one step", () => {
  const undo = createUndo("a");
  undo.change("b");
  undo.change("bc", "name", 1000);
  undo.change("bcd", "name", 1500);
  undo.change("bcde", "name", 4000);
  const back = () => (undo.undo(), undo.current);
  expect([back(), back(), back(), back()]).toEqual(["bcd", "b", "a", "a"]);
  undo.redo();
  expect([undo.current, undo.canRedo]).toEqual(["b", true]);
  undo.change("x");
  expect([undo.canRedo, undo.canUndo]).toEqual([false, true]);
  undo.reset("new");
  expect([undo.current, undo.canUndo]).toEqual(["new", false]);
});

test("zooming keeps what the mouse points at, and has limits", () => {
  const camera = zoomed({ x: 0, y: 0, zoom: 1 }, 2, { x: 100, y: 50 });
  expect(toDrawing(camera, { x: 100, y: 50 })).toEqual({ x: 100, y: 50 });
  expect(zoomed(camera, 50, { x: 0, y: 0 }).zoom).toBe(2);
  expect(zoomed(camera, 0, { x: 0, y: 0 }).zoom).toBe(0.2);
});

test("showing all puts everything in the middle, and never larger than it is", () => {
  const box = { x: 100, y: 100, width: 200, height: 100 };
  expect(showingAll([box], { width: 1000, height: 500 })).toEqual({ zoom: 1, x: 300, y: 100 });
  const camera = showingAll([box, { ...box, x: 2000 }], { width: 1000, height: 500 });
  expect(camera.zoom).toBeCloseTo(920 / 2100);
  expect(showingAll([], { width: 10, height: 10 })).toEqual({ x: 0, y: 0, zoom: 1 });
});

test("a new node does not cover another one", () => {
  const box = { x: 0, y: 0, width: 200, height: 100 };
  const place = freePlace({ x: 10, y: 10 }, box, [box]);
  expect(overlaps({ ...box, ...place }, box)).toBe(false);
  expect(boxBetween({ x: 10, y: 0 }, { x: 0, y: 5 })).toEqual({ x: 0, y: 0, width: 10, height: 5 });
});

test("a node of the flow has the ports that its settings give, and its links end at them", () => {
  const view = viewOf({ id: "n1", x: 10, y: 20, type: "flow.and@1", settings: {} }, drawing, undefined, false);
  expect(view).toMatchObject({ title: "And", subtitle: "", hidden: 0 });
  expect(view.inputs.map(({ label }) => label)).toEqual(["A", "B"]);
  expect(placeOfPort(view, "inputs.b")).toEqual({ x: 10, y: 20 + headerHeight + 1.5 * rowHeight });
  expect(placeOfPort(view, "outputs.result")).toEqual({ x: 10 + view.width, y: 20 + headerHeight + 0.5 * rowHeight });
  expect(viewOf({ id: "n1", x: 0, y: 0, type: "flow.delay@1", settings: { onAfter: -1 } }, drawing, undefined, false).problem).toContain("Wait before it becomes true");
});

test("a block with several inputs of the same type gets another one when the last one is taken, up to the most that it can have", () => {
  const inputsOf = (type: string, taken: readonly string[], more: object = {}) => {
    const block = { id: "n1", x: 0, y: 0, type, settings: {}, ...more };
    const links = taken.map((input, place) => link(`l${place}`, "lamp.outputs.on", `n1.inputs.${input}`));
    return viewOf(block, { nodes: [block, lamp()], links }, undefined, false).inputs.map(({ address }) => address.slice("inputs.".length));
  };
  expect(inputsOf("flow.graph@1", [])).toEqual(["value1"]);
  expect(inputsOf("flow.graph@1", ["value1"])).toEqual(["value1", "value2"]);
  expect(inputsOf("flow.graph@1", ["value1", "value2", "value3", "value4"])).toHaveLength(4);
  expect(inputsOf("flow.or@1", ["a"])).toEqual(["a", "b"]);
  expect(inputsOf("flow.or@1", ["b"])).toEqual(["a", "b", "c"]);
  // One that is free again stays where it is, so that the others keep their places and colours.
  expect(inputsOf("flow.graph@1", ["value1", "value3"])).toEqual(["value1", "value2", "value3", "value4"]);
  // A default value uses the input as a link does.
  expect(inputsOf("flow.and@1", ["a"], { values: { b: true } })).toEqual(["a", "b", "c"]);
});

test("any port of a block or a device can be hidden, unless it has a link", () => {
  const block = { ...node("n1"), hidden: ["calls.turnOff", "inputs.on", "outputs.on"] };
  const view = viewOf(block, drawing, undefined, false);
  expect([view.inputs.map(({ address }) => address), view.outputs.map(({ address }) => address)]).toEqual([["calls.toggle", "calls.turnOn"], ["outputs.on"]]);
  // The user has decided about it, so it is not among those that there are more of.
  expect(view.hidden).toBe(0);
  const device = lamp({ hidden: ["outputs.on", "outputs.power"] });
  const shownOf = (isOpen: boolean) => viewOf(device, { nodes: [], links: [] }, known(["on", "power", "energy"], ["inputs.on", "outputs.on"]), isOpen);
  expect(shownOf(false)).toMatchObject({ outputs: [], hidden: 1 });
  expect(shownOf(true).outputs.map(({ address }) => address)).toEqual(["outputs.on", "outputs.power", "outputs.energy"]);
});

test("a flow can hide every port without a link, whatever its nodes show, and then no node says that there are more", () => {
  const hiding = (each: DrawnNode, links: Drawing, object?: KnownObject) => viewOf(each, { ...links, hidesUnlinked: true }, object, false);
  expect(hiding(node("n1"), drawing)).toMatchObject({ inputs: [], outputs: [{ address: "outputs.on" }], hidden: 0 });
  expect(hiding(lamp({ shown: ["outputs.power"] }), { nodes: [], links: [] }, known(["on", "power", "energy"], ["inputs.on", "outputs.on"]))).toMatchObject({ inputs: [], outputs: [], hidden: 0 });
});

test("that a flow hides them is saved with it, is kept by every change, and does not start it again", () => {
  const hiding = { ...drawing, hidesUnlinked: true as const };
  expect(readDrawing(hiding)).toEqual(hiding);
  expect(readDrawing({ ...drawing, hidesUnlinked: false })).toEqual(drawing);
  expect(() => readDrawing({ ...drawing, hidesUnlinked: "yes" })).toThrow("true or false");
  expect(isSameFlow(drawing, hiding)).toBe(true);
  const script: Drawing = { ...hiding, nodes: [...hiding.nodes, { id: "s", x: 0, y: 0, type: "flow.script@1", settings: {} }] };
  const changed = [removeParts(hiding, new Set(["n2"])), changeSetting(script, "s", "code", "1"), moveNodes(hiding, new Set(["n1"]), 20, 0), changeType(script, "s", "flow.script@1", {}, findBlockTypeIn(new Map())).drawing, replaceObject(hiding, new Set(["lamp"]), { object: "home/other", definition: {} }, () => undefined, () => undefined).drawing];
  expect(changed.map(({ hidesUnlinked }) => hidesUnlinked)).toEqual([true, true, true, true, true]);
});

test("choosing which ports are shown says only what differs from what the node shows by itself", () => {
  const usual = new Set(["outputs.on"]);
  const [without, withMore] = [showPort(lamp(), "outputs.on", false, usual), showPort(lamp(), "outputs.power", true, usual)];
  expect([without, withMore]).toEqual([lamp({ hidden: ["outputs.on"] }), lamp({ shown: ["outputs.power"] })]);
  expect([showPort(without, "outputs.on", true, usual), showPort(withMore, "outputs.power", false, usual)]).toEqual([lamp(), lamp()]);
});

test("all ports without a link can be hidden at once, and then the node does not say that there are more", () => {
  const device = known(["on", "power", "energy"], ["inputs.on", "outputs.on"]);
  const links = [link("l1", "lamp.outputs.power", "n1.inputs.on")];
  const drawn: Drawing = { nodes: [lamp({ shown: ["outputs.energy"] })], links };
  const all = ["inputs.on", "outputs.on", "outputs.power", "outputs.energy"];
  const simple = hideUnlinked(drawn.nodes[0]!, all, new Set(["outputs.power"]));
  expect(simple).toEqual(lamp({ hidden: ["inputs.on", "outputs.on", "outputs.energy"] }));
  const view = viewOf(simple, drawn, device, false);
  expect([...view.inputs, ...view.outputs].map(({ address }) => address)).toEqual(["outputs.power"]);
  expect(view.hidden).toBe(0);
});

test("what says that there are more ports is right below the last one, also in a node that is taller than it needs to be", () => {
  const viewed = (more: object, isOpen = false) => viewOf(lamp(more), { nodes: [], links: [] }, known(["on", "power"], ["inputs.on", "outputs.on"]), isOpen);
  expect(viewed({})).toMatchObject({ hidden: 1, height: 100, moreTop: headerHeight + rowHeight });
  expect(viewed({ height: 300 })).toMatchObject({ height: 300, moreTop: headerHeight + rowHeight });
  // The button that shows fewer again has the same place below the ports.
  expect(viewed({}, true)).toMatchObject({ hidden: 0, moreTop: headerHeight + 2 * rowHeight });
  // A body uses the room that is left, and the text is then below it.
  const withBody = viewOf(lamp({ height: 300 }), { nodes: [], links: [] }, known(["on", "power"], ["outputs.on"]), false, undefined, { ...genericLayout, hasBody: true, minHeight: 60 });
  expect(withBody.moreTop).toBe(withBody.bodyTop + withBody.bodyHeight);
});

test("what is hidden follows a port of a script that gets another name, and does not start the flow again", () => {
  const ports = (name: string) => [{ name, valueType: "boolean@1" }];
  const drawn: Drawing = { nodes: [{ id: "n1", x: 0, y: 0, type: "flow.script@1", settings: { inputs: ports("a") }, hidden: ["inputs.a", "outputs.log"] }], links: [] };
  expect(changeSetting(drawn, "n1", "inputs", ports("first")).nodes[0]).toMatchObject({ hidden: ["inputs.first", "outputs.log"] });
  expect(readDrawing(drawn)).toEqual(drawn);
  expect(isSameFlow(drawn, { ...drawn, nodes: [{ ...drawn.nodes[0]!, hidden: [] }] })).toBe(true);
  expect(() => readDrawing({ nodes: [{ ...node("n1"), hidden: "all" }], links: [] })).toThrow("not a list of ports");
});

const state = { portType: "state", valueType: "boolean@1" } as const;
function known(names: string[], mainPorts: string[]): KnownObject {
  const outputs = Object.fromEntries([...names, "error", "_debug"].map((name) => [name, state]));
  return { isLoaded: true, object: { name: "Ceiling", tags: { room: ["Kitchen"] } } as unknown as LiveObject, described: { inputs: { on: state }, outputs, calls: {}, config: {} }, mainPorts: new Set(mainPorts), groupBy: "room" };
}

test("a device shows its main ports, those that are linked, and those that the user wants", () => {
  const names = ["on", "power", "energy", "voltage", "current"];
  const shownOf = (more: object, mainPorts: string[], isOpen = false) => viewOf(lamp(more), { nodes: [], links: [link("l1", "lamp.outputs.current", "n1.inputs.on")] }, known(names, mainPorts), isOpen);
  expect(shownOf({}, ["inputs.on", "outputs.on"])).toMatchObject({ title: "Ceiling", subtitle: "Kitchen", hidden: 3 });
  expect(shownOf({}, ["inputs.on", "outputs.on"]).outputs.map(({ address }) => address)).toEqual(["outputs.on", "outputs.current"]);
  expect(shownOf({ shown: ["outputs.power"] }, ["outputs.on"]).outputs.map(({ label }) => label)).toEqual(["On", "Power", "Current"]);
  expect(shownOf({}, []).outputs.map(({ label }) => label)).toEqual(["On", "Power", "Energy", "Current"]);
  expect(shownOf({}, [], true)).toMatchObject({ hidden: 0 });
});

test("a device that is gone keeps the ports that are linked, and says that it is gone", () => {
  const view = viewOf(lamp({ name: "Lamp" }), drawing, { isLoaded: true, mainPorts: new Set() }, false);
  expect(view).toMatchObject({ title: "Lamp", problem: expect.stringContaining("It does not exist right now"), inputs: [{ address: "inputs.on", label: "On" }], outputs: [] });
  expect(viewOf(lamp(), drawing, undefined, false).problem).toBeUndefined();
});

test("values are short texts", () => {
  expect([valueText(true, "boolean@1"), valueText(21.456, { type: "number@1", unit: "°C" }), valueText(undefined, "number@1")]).toEqual(["true", "21.46 °C", ""]);
  expect(valueText("a", { type: "enum@1", choices: [{ value: "a", name: "Away" }] })).toBe("Away");
  expect(valueText({ red: 255, green: 0, blue: 0 }, "rgb-color@1")).toBe("#ff0000");
  expect(valueText(new Date(2026, 11, 24, 18, 5).getTime(), "date-time@1")).toBe("2026-12-24 18:05");
  expect(exactDurationText(5_400_000)).toBe("1 h 30 min");
  expect([splitDuration(300_000), splitDuration(90_000), splitDuration(0)]).toEqual([{ count: 5, unit: 60_000 }, { count: 90, unit: 1000 }, { count: 0, unit: 1000 }]);
});

const oneNode = (type: string, settings: Record<string, unknown>, ...links: [from: string, to: string][]): Drawing => ({
  nodes: [{ id: "n1", x: 0, y: 0, type: `flow.${type}@1`, settings }, { id: "n2", x: 0, y: 0, object: "home/lamp" }],
  links: links.map(([from, to], place) => ({ id: `l${place + 1}`, from: { node: from.startsWith("home.") ? "n2" : "n1", port: from.replace("home.", "") }, to: { node: to.startsWith("home.") ? "n2" : "n1", port: to.replace("home.", "") } })),
});
const settingsOf = ({ nodes }: Drawing) => (nodes[0] as { settings: unknown }).settings;
const endsOf = ({ links }: Drawing) => links.map(({ from, to }) => `${from.port} > ${to.port}`);

test("another type of value leaves out what does not fit it, and keeps the rest", () => {
  const compared = oneNode("compare", { valueType: "number@1", how: "above", with: 25 });
  expect(settingsOf(changeSetting(compared, "n1", "valueType", "string@1"))).toEqual({ valueType: "string@1" });
  expect(settingsOf(changeSetting({ ...compared, nodes: [{ ...compared.nodes[0]!, settings: { how: "equal", with: 25 } } as DrawnNode] }, "n1", "valueType", "string@1"))).toEqual({ valueType: "string@1", how: "equal" });
  // What the user has just written stays as it is, so that it can be corrected.
  expect(settingsOf(changeSetting(compared, "n1", "with", undefined))).toEqual({ valueType: "number@1", how: "above", with: undefined });
});

test("a link follows a port of a script that gets another name, and goes away with one that is removed", () => {
  const ports = (...names: string[]) => names.map((name) => ({ name, valueType: "boolean@1" }));
  const drawn = oneNode("script", { inputs: ports("a", "b"), events: ports("done") }, ["home.outputs.on", "inputs.a"], ["home.outputs.on", "inputs.b"], ["outputs.done", "home.calls.blink"]);
  expect(endsOf(changeSetting(drawn, "n1", "inputs", ports("first", "b")))).toEqual(["outputs.on > inputs.first", "outputs.on > inputs.b", "outputs.done > calls.blink"]);
  expect(endsOf(changeSetting(drawn, "n1", "events", ports("ready")))).toEqual(["outputs.on > inputs.a", "outputs.on > inputs.b", "outputs.ready > calls.blink"]);
  expect(endsOf(changeSetting(drawn, "n1", "inputs", ports("b")))).toEqual(["outputs.on > inputs.b", "outputs.done > calls.blink"]);
});

test("a setting that there is no longer is left out when another one is changed, and the links stay", () => {
  const drawn = oneNode("or", { count: 3 }, ["home.outputs.on", "inputs.a"], ["home.outputs.on", "inputs.c"]);
  const changed = changeSetting(drawn, "n1", "isOpposite", true);
  expect([settingsOf(changed), endsOf(changed)]).toEqual([{ isOpposite: true }, ["outputs.on > inputs.a", "outputs.on > inputs.c"]]);
});

test("an example is put after the line where the user was, with its indentation, or else at the beginning of setup", () => {
  const code = "let a;\n\nfunction setup() {\n  one();\n}\n";
  expect(insertExample(code, "two(\n  2);").code).toBe("let a;\n\nfunction setup() {\n  two(\n    2);\n  one();\n}\n");
  const after = insertExample(code, "two();", code.indexOf("one"));
  expect(after.code).toBe("let a;\n\nfunction setup() {\n  one();\n  two();\n}\n");
  expect(after.code.slice(0, after.place)).toEndWith("two();");
  // A line that is empty is used, and one that opens something is indented one step more.
  expect(insertExample("a(() => {\n  \n});", "b();", 11).code).toBe("a(() => {\n  b();\n});");
  expect(insertExample("a(() => {\n});", "b();", 3).code).toBe("a(() => {\n  b();\n});");
  expect(insertExample("", "b();").code).toBe("function setup() {\n  b();\n}\n");
  expect(insertExample("let a;", "b();").code).toBe("let a;\n\nfunction setup() {\n  b();\n}\n");
});

test("there is an example for each port of a script, with its name and a value that fits", () => {
  const port = (name: string, valueType: string) => [{ name, valueType }];
  const examples = examplesFor({ inputs: port("warmth", "number@1"), calls: port("ring", "none"), outputs: port("said", "string@1"), events: port("done", "none") });
  const codes = examples.map(({ code }) => code).join("\n");
  for (const wanted of ["inputs.warmth.onChange((value)", "inputs.warmth.onSet((value)", "calls.ring.onCall(()", 'outputs.said.value = "text"', "outputs.done.emit()", "log("]) expect(codes).toContain(wanted);
});

test("nodes are in the categories of their plugins, the usual ones first, and a search looks at all their words", () => {
  const node = (title: string, category: string) => ({ name: `x.${title}@1` as const, title, category, description: `Does ${title}`, settings: () => ({}), ports: () => ({}) });
  const types = [node("Zebra", "Zoo"), node("Speak", "Audio"), node("Compare", "Logic"), node("Wait", "Time"), node("Ant", "Bees")];
  const titles = (search: string) => blockGroups(types, search).map(({ title, entries }) => [title, ...entries.map((each) => each.title)].join(" "));
  expect(titles("")).toEqual(["Logic Compare", "Time Wait", "Audio Speak", "Bees Ant", "Zoo Zebra"]);
  expect(titles("does zeb")).toEqual(["Zoo Zebra"]);
  expect(titles("audio")).toEqual(["Audio Speak"]);
});

test("a node of a script type has settings only where it differs from its version", () => {
  const port = (name: string) => ({ key: "a", name, valueType: "boolean@1" });
  const version = { number: 3, madeAt: 0, inputs: [port("a")], calls: [], outputs: [], events: [], code: "inputs.a;" };
  const find = findBlockTypeIn(new Map([["light", { id: "flow/script-types/light", name: "Light", description: "For a room", notes: "", category: "Rooms", versions: [version] }]]));
  const drawn = { ...oneNode("script.light", {}, ["home.outputs.on", "inputs.a"]) };
  drawn.nodes = [{ ...drawn.nodes[0]!, type: "flow.script.light@3" } as DrawnNode, drawn.nodes[1]!];
  const viewed = (drawing: Drawing) => viewOf(drawing.nodes[0]!, drawing, undefined, false, find);
  expect(viewed(drawn)).toMatchObject({ title: "Light", subtitle: "Version 3", inputs: [{ label: "a" }] });
  const renamed = changeSetting(drawn, "n1", "inputs", [port("motion")], find);
  // The code of the type is not in the node, so it is copied when it changes.
  expect(settingsOf(renamed)).toEqual({ inputs: [port("motion")], code: "inputs.motion;" });
  expect([endsOf(renamed), viewed(renamed).subtitle]).toEqual([["outputs.on > inputs.motion"], "Version 3, changed"]);
  expect(settingsOf(changeSetting(renamed, "n1", "inputs", [port("a")], find))).toEqual({});
  expect(viewOf({ ...drawn.nodes[0]!, type: "flow.script.light@2" } as DrawnNode, drawn, undefined, false, find)).toMatchObject({ title: "light", problem: expect.stringContaining("does not exist any more") });
});

test("objects are divided by a tag, their type, their plugin or nothing, and found by any of them", () => {
  const object = (name: string, type: string, room?: string, given?: string) => ({ id: `hue/${name}`, name, type: [type, "device@1"], owner: "hue", ...(room && { tags: { room: [room] } }), ...(given && { userTags: { room: given.split("+") } }) });
  const objects = [object("Lamp 10", "light@1", "Office"), object("Lamp 2", "light@1", "Office"), object("Button", "push-button@1"), object("Oven", "acme.oven@1", "Hall", "Kitchen+Office")];
  const typeNames = typeNamesIn((type) => (type === "light@1" ? { one: "Lamp", several: "Lamps" } : undefined));
  const grouped = (by: Grouping, search = "") => objectGroups(objects, by, search, (name) => name.toUpperCase(), { typeNames, groupBy: "room" }).map(({ title, entries }) => `${title}: ${entries.map((each) => each.title).join(", ")}`);
  expect(grouped("tag:room")).toEqual(["Kitchen: Oven", "Office: Lamp 2, Lamp 10, Oven", "No room: Button"]);
  expect(grouped("tag:used-by")).toEqual(["No used by: Button, Lamp 2, Lamp 10, Oven"]);
  expect(groupingsFor([{ tag: "room", title: "Room" }]).map(({ value }) => value)).toEqual(["tag:room", "type", "plugin", "none"]);
  expect([usualGrouping("project"), usualGrouping(undefined)]).toEqual(["tag:project", "type"]);
  expect(grouped("type")).toEqual(["Lamp: Lamp 2, Lamp 10", "Oven: Oven", "Push button: Button"]);
  expect(grouped("plugin")).toEqual(["HUE: Button, Lamp 2, Lamp 10, Oven"]);
  expect(grouped("none", "office lamp")).toEqual([": Lamp 2, Lamp 10"]);
});

test("a default value is set and taken away, follows its port, and goes away when it no longer fits", () => {
  const ports = (...given: [name: string, valueType: string][]) => given.map(([name, valueType]) => ({ name, valueType }));
  const valuesOf = ({ nodes }: Drawing) => (nodes[0] as { values?: unknown }).values;
  const drawn = changeValue(changeValue(oneNode("script", { inputs: ports(["a", "number@1"], ["b", "boolean@1"]) }), "n1", "a", 5), "n1", "b", true);
  expect(valuesOf(drawn)).toEqual({ a: 5, b: true });
  expect(valuesOf(changeValue(drawn, "n1", "a", undefined))).toEqual({ b: true });
  expect(valuesOf(changeValue(changeValue(drawn, "n1", "a", undefined), "n1", "b", undefined))).toBeUndefined();
  expect(valuesOf(changeSetting(drawn, "n1", "inputs", ports(["first", "number@1"], ["b", "boolean@1"])))).toEqual({ first: 5, b: true });
  expect(valuesOf(changeSetting(drawn, "n1", "inputs", ports(["a", "string@1"], ["b", "boolean@1"])))).toEqual({ b: true });
  expect(valuesOf(changeSetting(drawn, "n1", "inputs", ports(["b", "boolean@1"])))).toEqual({ b: true });
  // Copies have them too.
  expect(valuesOf(copyParts(drawn, new Set(["n1"])))).toEqual({ a: 5, b: true });
});

test("a default value is written as it is, and anything but a number or a text as JSON", () => {
  const written = (type: string, text: string) => defaultValueFrom(type, text);
  expect([written("number@1", "2.5"), written("string@1", "5"), written("json@1", '{"a":1}'), written("json@1", " ")]).toEqual([{ value: 2.5 }, { value: "5" }, { value: { a: 1 } }, { value: undefined }]);
  expect(written("json@1", "warm")).toEqual({ problem: expect.stringContaining("not JSON") });
  expect([defaultValueText("string@1", "5"), defaultValueText("json@1", "5"), defaultValueText("json@1", undefined)]).toEqual(["5", '"5"', ""]);
});

test("a default value is seen on the node, but not while a link decides", () => {
  const compared = { ...oneNode("compare", {}).nodes[0]!, values: { value: 3 } } as DrawnNode;
  const inputOf = (links: Drawing["links"]) => viewOf(compared, { nodes: [compared], links }, undefined, false).inputs[0]!;
  expect(inputOf([]).defaultValue).toBe(3);
  expect(inputOf([link("l1", "x.outputs.on", "n1.inputs.value")]).defaultValue).toBeUndefined();
});

test("the code follows a port that gets another name, in one step with its links", () => {
  const port = (name: string) => [{ name, valueType: "boolean@1" }];
  const code = "inputs.a.onChange(() => outputs.a.value = inputs\n  .a.value && inputs.ab.value && calls.a && my.inputs.a && inputs?.a);";
  const drawn = oneNode("script", { inputs: port("a"), outputs: port("a"), code }, ["home.outputs.on", "inputs.a"]);
  const renamed = changeSetting(drawn, "n1", "inputs", port("motion"));
  expect(endsOf(renamed)).toEqual(["outputs.on > inputs.motion"]);
  expect((settingsOf(renamed) as { code: string }).code).toBe("inputs.motion.onChange(() => outputs.a.value = inputs\n  .motion.value && inputs.ab.value && calls.a && my.inputs.a && inputs?.motion);");
  // An event is an output too.
  const withEvent = oneNode("script", { events: port("done"), code: "outputs.done.emit();" });
  expect((settingsOf(changeSetting(withEvent, "n1", "events", port("ready"))) as { code: string }).code).toBe("outputs.ready.emit();");
});

test("a name that another port has, or that cannot be written in code, is refused", () => {
  expect(problemWithPortName("motion", ["light"])).toBeUndefined();
  expect(problemWithPortName("light", ["light"])).toBe('There is already a port with the name "light"');
  expect(problemWithPortName("not good", [])).toContain("cannot be the name of a port");
  expect(problemWithPortName("log", [])).toContain("is there already");
});

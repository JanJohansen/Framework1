import { expect, test } from "bun:test";
import { typeNamesIn, type ObjectSummary } from "@f1/sdk";
import type { Card, GroupCard } from "../src/types/layout.ts";
import { fitting, typesIn, partsOfAll, rowsOfGroup, sectionsOf, titleOfGroup } from "../src/ui/group.ts";

const object = (id: string, type: string[], room?: string, more: Partial<ObjectSummary> = {}): ObjectSummary => ({ id, type, owner: id.split("/")[0]!, online: true, ...(room && { tags: { room: [room] } }), ...more });
const all = [
  object("hue/ceiling", ["light@1", "device@1"], "Kitchen"),
  object("hue/loose", ["light@1", "device@1"]),
  object("zigbee/desk", ["light@1"], "Attic"),
  object("zigbee/plug", ["switchable@1", "zigbee.plug@1"], "Kitchen"),
  object("flow/heating/link", ["link@1"], undefined, { tags: { flow: ["flow/heating"], links: ["hue/loose"] } }),
];
const listed = all.slice(0, 4);
const several: Record<string, string> = { "light@1": "Lamps", "device@1": "Devices", "switchable@1": "Things to turn on and off" };
const typeNames = typeNamesIn((type) => (several[type] === undefined ? undefined : { one: "Not used here", several: several[type] }));
const find = (what: GroupCard["find"]) => fitting(what, listed, all).map(({ id }) => id);
const group = (more: Partial<GroupCard> = {}): Card & GroupCard => ({ key: "c1", x: 0, y: 0, width: 32, height: 6, type: "group", find: { type: "light@1" }, each: { width: 12, height: 8 }, ...more });

test("an object must fit all that is chosen, and nothing is found before something is", () => {
  expect(find({ type: "light@1" })).toEqual(["hue/ceiling", "hue/loose", "zigbee/desk"]);
  expect(find({ type: "light@1", tags: { room: "Kitchen" } })).toEqual(["hue/ceiling"]);
  expect(find({ owner: "zigbee" })).toEqual(["zigbee/desk", "zigbee/plug"]);
  expect(find({ flow: "flow/heating" })).toEqual(["hue/loose"]);
  expect(find({})).toEqual([]);
});

test("every type that something has can be chosen, also one that only a plugin knows", () => {
  expect(typesIn(listed, typeNames)).toEqual([{ value: "device@1", name: "Devices" }, { value: "light@1", name: "Lamps" }, { value: "zigbee.plug@1", name: "Plug" }, { value: "switchable@1", name: "Things to turn on and off" }]);
});

test("a group leaves out what the user does not want, and can be divided by a tag with the rest last", () => {
  const ids = (card: GroupCard) => sectionsOf(card, listed, all).map(({ title, objects }) => [title, ...objects.map(({ id }) => id)]);
  expect(ids(group({ leavesOut: ["hue/ceiling"] }))).toEqual([[undefined, "hue/loose", "zigbee/desk"]]);
  expect(ids(group({ headings: "room" }))).toEqual([["Attic", "zigbee/desk"], ["Kitchen", "hue/ceiling"], ["No room", "hue/loose"]]);
  expect(ids(group({ headings: "project" }))).toEqual([["No project", "hue/ceiling", "hue/loose", "zigbee/desk"]]);
  expect(ids(group({ find: { tags: { room: "Cellar" } } }))).toEqual([]);
  expect(ids(group({ find: { tags: { room: "Kitchen", floor: "1" } } }))).toEqual([]);
});

test("a group needs a row of cards for as many as fit beside each other, and two steps for each heading", () => {
  const rows = (card: Card & GroupCard) => rowsOfGroup(card, sectionsOf(card, listed, all));
  expect(rows(group())).toBe(2 + 2 * 8);
  expect(rows(group({ hidesName: true }))).toBe(2 * 8);
  expect(rows({ ...group(), width: 36 })).toBe(2 + 8);
  expect(rows(group({ headings: "room" }))).toBe(2 + 3 * (2 + 8));
  // One that is narrower than what it shows has one in each row.
  expect(rows({ ...group(), width: 6 })).toBe(2 + 3 * 8);
  expect(rows(group({ find: {} }))).toBe(2 + 2);
});

test("a group is called what it shows until the user gives it a name", () => {
  const title = (card: GroupCard) => titleOfGroup(card, (id) => `the name of ${id}`, (owner) => `the plugin ${owner}`, typeNames);
  expect(title(group({ find: { type: "light@1", tags: { room: "Kitchen" } } }))).toBe("Lamps, Kitchen");
  expect(title(group({ find: { flow: "flow/heating", owner: "hue" } }))).toBe("the plugin hue, the name of flow/heating");
  expect(title(group({ name: "Upstairs" }))).toBe("Upstairs");
  expect(title(group({ find: {} }))).toBe("Group");
});

test("what can be chosen is what any of the objects has, once for all that call it the same", () => {
  const port = (name: string, label = name) => ({ name, label, isSetting: false, isCall: false });
  const found = partsOfAll([
    { isWhole: false, parts: ["heading"], ports: [port("on", "On"), port("number-ceiling_level", "Level")], shown: ["on"] },
    { isWhole: true, parts: [], ports: [], shown: [] },
    { isWhole: false, parts: ["heading", "body"], ports: [port("on", "On"), port("number-window_level", "Level"), port("color", "Colour")], shown: ["number-window_level"] },
  ]);
  expect(found).toMatchObject({ isWhole: false, parts: ["heading", "body"], shown: ["On", "Level"] });
  expect(found!.ports.map(({ name, label, note }) => [name, label, note])).toEqual([["On", "On", "2 of 3"], ["Level", "Level", "2 of 3"], ["Colour", "Colour", "1 of 3"]]);
  expect(partsOfAll([])).toBeUndefined();
});

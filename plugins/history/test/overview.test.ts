import { expect, test } from "bun:test";
import { typeNamesIn, type RecordedOutput } from "@f1/sdk";
import { usualRecording } from "../src/ui/address.ts";
import { choicesIn, chosenOfTags, filtersOfTags, inTheEnd, tagsFrom, valueGroupsIn, listedFor, objectsOf, ofValueGroup, roomOf, type ListedObject } from "../src/ui/overview.ts";

const object = (id: string, name: string, more: object = {}) => ({ id, name, type: ["lamp@1"], owner: "hue", online: true, ...more }) as unknown as ListedObject;
const recorded = (address: string, bytes: number, more: Partial<RecordedOutput> = {}): RecordedOutput => ({ address, valueGroup: "boolean", policy: "choices", entries: 1, bytes, ...more });
const typeNames = typeNamesIn(() => ({ one: "Bulb" }));
const objects = objectsOf(
  {
    "hue/b": object("hue/b", "Kitchen lamp", { tags: { room: ["Kitchen"] } }),
    "hue/a": object("hue/a", "Hall lamp", { tags: { room: ["Hall"] }, userTags: { room: ["Entrance"] } }),
    "hue/c": object("hue/c", "Attic lamp"),
    "type/lamp@1": object("type/lamp@1", "Lamp", { type: ["type@1"] }),
  },
  [recorded("hue/a:outputs.on", 100, { expectedBytes: 5000 }), recorded("hue/a:outputs.level", 50, { valueGroup: "number" }), recorded("hue/b:outputs.on", 900, { expectedBytes: 1000 }), recorded("hue/old:outputs.on", 70, { policy: "off" })],
  typeNames,
);
const namesFor = (more: object) => listedFor(objects, { ...usualRecording, ...more }).map(({ name }) => name);

test("the list has every object that can be recorded, and those that are gone but have left history", () => {
  expect(objects.map(({ name, isGone, outputs }) => [name, isGone, outputs.map(({ output }) => output)])).toEqual([
    ["Attic lamp", false, []],
    ["Hall lamp", false, ["on", "level"]],
    ["hue/old", true, ["on"]],
    ["Kitchen lamp", false, ["on"]],
  ]);
});

test("it is filtered by whether it is recorded, by tags and type, and by every word of a search", () => {
  expect(namesFor({})).toEqual(["Hall lamp", "Kitchen lamp"]);
  expect(namesFor({ which: "not" })).toEqual(["Attic lamp"]);
  expect(namesFor({ which: "gone" })).toEqual(["hue/old"]);
  expect(namesFor({ which: "all", search: " LAMP hall " })).toEqual(["Hall lamp"]);
  expect(namesFor({ which: "all", search: "bulb attic" })).toEqual(["Attic lamp"]);
  // The room that a user has given counts before that of the owner.
  expect(namesFor({ tags: { room: "Entrance" } })).toEqual(["Hall lamp"]);
  expect(namesFor({ which: "all", type: "sensor@1" })).toEqual([]);
  expect(choicesIn(objects, typeNames, "room")).toEqual({ tags: [{ tag: "room", title: "Room", values: ["Entrance", "Kitchen"] }], types: [{ value: "lamp@1", name: "Bulb" }] });
});

test("the list of the browser is filtered by the value group, and has only the outputs of that value group", () => {
  expect(valueGroupsIn(objects)).toEqual([{ value: "number", name: "Number" }, { value: "boolean", name: "Boolean" }]);
  expect(ofValueGroup(objects, "number").map(({ name, outputs }) => [name, outputs.map(({ output }) => output)])).toEqual([["Hall lamp", ["level"]]]);
  expect(ofValueGroup(objects, "text")).toEqual([]);
  // Without a value group, only what nothing has been recorded of is left out.
  expect(ofValueGroup(objects, "").map(({ name }) => name)).toEqual(["Hall lamp", "hue/old", "Kitchen lamp"]);
});

test("the filters of the tags have what is in the address, by the names of the tags", () => {
  expect(filtersOfTags([{ tag: "room", title: "Room", values: ["Hall", "Kitchen"] }])).toEqual([{ key: "tag:room", title: "Room", values: [{ value: "Hall", name: "Hall" }, { value: "Kitchen", name: "Kitchen" }] }]);
  expect(chosenOfTags({ room: "Kitchen" })).toEqual({ "tag:room": ["Kitchen"] });
  expect(tagsFrom({ "tag:room": ["Kitchen"], type: ["lamp@1"] })).toEqual({ room: "Kitchen" });
});

test("what is taken in the end is said as soon as it is known of something", () => {
  const room = { recorded: 2, bytes: 10, expectedBytes: 5000, unknown: 0 };
  expect(inTheEnd(room)).toBe("5 KB");
  expect(inTheEnd({ ...room, unknown: 1 })).toBe("over 5 KB");
  expect(inTheEnd({ ...room, unknown: 2 })).toBeUndefined();
  expect(inTheEnd({ ...room, expectedBytes: 100, unknown: 1 })).toBeUndefined();
});

test("a browser without a name is called what it says about itself", () => {
  const [browser] = objectsOf({ "client/browser-1": object("client/browser-1", undefined as unknown as string, { type: ["client@1"], description: "Windows, Edge" }) }, [], typeNames);
  expect(browser?.name).toBe("Windows, Edge");
});

test("what takes the most comes first, now or in the end", () => {
  expect(namesFor({ order: "now" })).toEqual(["Kitchen lamp", "Hall lamp"]);
  expect(namesFor({ order: "end" })).toEqual(["Hall lamp", "Kitchen lamp"]);
});

test("the room of several outputs says of how many nobody can tell, and what is not recorded any more is gone in the end", () => {
  expect(roomOf(objects.flatMap(({ outputs }) => outputs))).toEqual({ recorded: 3, bytes: 1120, expectedBytes: 6050, unknown: 1 });
});

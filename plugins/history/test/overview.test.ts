import { expect, test } from "bun:test";
import type { RecordedOutput } from "@f1/sdk";
import { usualRecording } from "../src/ui/address.ts";
import { choicesIn, kindsIn, listedFor, objectsOf, ofKind, roomOf, sizeText, titleOfType, type ListedObject } from "../src/ui/overview.ts";

const object = (id: string, name: string, more: object = {}) => ({ id, name, type: ["lamp@1"], owner: "hue", online: true, ...more }) as unknown as ListedObject;
const recorded = (address: string, bytes: number, more: Partial<RecordedOutput> = {}): RecordedOutput => ({ address, kind: "boolean", policy: "choices", entries: 1, bytes, ...more });
const objects = objectsOf(
  {
    "hue/b": object("hue/b", "Kitchen lamp", { tags: { room: ["Kitchen"] } }),
    "hue/a": object("hue/a", "Hall lamp", { tags: { room: ["Hall"] }, userTags: { room: ["Entrance"] } }),
    "hue/c": object("hue/c", "Attic lamp"),
    "type/lamp@1": object("type/lamp@1", "Lamp", { type: ["type@1"] }),
  },
  [recorded("hue/a:outputs.on", 100, { expectedBytes: 5000 }), recorded("hue/a:outputs.level", 50, { kind: "number" }), recorded("hue/b:outputs.on", 900, { expectedBytes: 1000 }), recorded("hue/old:outputs.on", 70, { policy: "off" })],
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

test("it is filtered by whether it is recorded, by room and type, and by every word of a search", () => {
  expect(namesFor({})).toEqual(["Hall lamp", "Kitchen lamp"]);
  expect(namesFor({ which: "not" })).toEqual(["Attic lamp"]);
  expect(namesFor({ which: "gone" })).toEqual(["hue/old"]);
  expect(namesFor({ which: "all", search: " LAMP hall " })).toEqual(["Hall lamp"]);
  // The room that a user has given counts before that of the owner.
  expect(namesFor({ room: "Entrance" })).toEqual(["Hall lamp"]);
  expect(namesFor({ which: "all", type: "sensor@1" })).toEqual([]);
  expect(choicesIn(objects)).toEqual({ rooms: ["Entrance", "Kitchen"], types: [{ value: "lamp@1", name: "Lamp" }] });
});

test("the list of the browser is filtered by the kind of value, and has only the outputs of that kind", () => {
  expect(kindsIn(objects)).toEqual([{ value: "number", name: "Number" }, { value: "boolean", name: "Boolean" }]);
  expect(ofKind(objects, "number").map(({ name, outputs }) => [name, outputs.map(({ output }) => output)])).toEqual([["Hall lamp", ["level"]]]);
  expect(ofKind(objects, "text")).toEqual([]);
  // Without a kind, only what nothing has been recorded of is left out.
  expect(ofKind(objects, "").map(({ name }) => name)).toEqual(["Hall lamp", "hue/old", "Kitchen lamp"]);
});

test("what takes the most comes first, now or in the end", () => {
  expect(namesFor({ order: "now" })).toEqual(["Kitchen lamp", "Hall lamp"]);
  expect(namesFor({ order: "end" })).toEqual(["Hall lamp", "Kitchen lamp"]);
});

test("the room of several outputs says of how many nobody can tell, and what is not recorded any more is gone in the end", () => {
  expect(roomOf(objects.flatMap(({ outputs }) => outputs))).toEqual({ recorded: 3, bytes: 1120, expectedBytes: 6050, unknown: 1 });
});

test("a size and a type are in words", () => {
  expect([0, 200, 1500, 45_600, 999_600, 12_340_000, 2.5e9].map(sizeText)).toEqual(["nothing", "under 1 KB", "1.5 KB", "46 KB", "1 MB", "12 MB", "2.5 GB"]);
  expect(titleOfType("acme.heat-pump@1")).toBe("Heat pump");
});

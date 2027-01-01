import { expect, test } from "bun:test";
import { typeNamesIn } from "@f1/sdk";
import { listOf, placeOf, summaryOf, type ListedObject } from "../src/ui/objects.ts";

function object(id: string, data: Partial<ListedObject> = {}): [string, ListedObject] {
  return [id, { id, type: ["light@1"], owner: "hue", online: true, ...data }];
}

const listed = (...objects: [string, ListedObject][]) => listOf(Object.fromEntries(objects), typeNamesIn((type) => (type === "light@1" ? { one: "Lamp" } : undefined)));

test("each object is listed with its name, ID, types and owner, and nothing else", () => {
  const rows = listed(object("hue/reading", { name: "Reading lamp", type: ["light@1", "acme.bulb@1"], tags: { room: ["living room"] } }));
  expect(rows).toEqual([{ id: "hue/reading", name: "Reading lamp", description: "", types: ["light@1", "acme.bulb@1"], typeTitles: ["Lamp", "Bulb"], owner: "hue", ownerId: "hue", online: true, isSystem: false, tags: { room: ["living room"] }, userTags: {} }]);
});

test("an object's description comes with its row, for the hover over its name", () => {
  expect(listed(object("hue/reading", { name: "Reading lamp", description: "Signify LCA001" }))[0]!.description).toBe("Signify LCA001");
});

test("an object without a name shows its ID", () => {
  expect(listed(object("hue/nameless"))[0]!.name).toBe("hue/nameless");
});

test("an owner is shown with the title of its plugin, and otherwise with its own name", () => {
  const rows = listed(
    object("hue/reading", { name: "Reading lamp" }),
    object("plugin/hue", { name: "Home Assistant", type: ["plugin@1"], owner: "f1" }),
    object("browser-1/panel", { owner: "browser-1", name: "Panel" }),
  );
  expect(Object.fromEntries(rows.map(({ id, owner }) => [id, owner]))).toEqual({
    "hue/reading": "Home Assistant",
    "plugin/hue": "f1",
    "browser-1/panel": "browser-1",
  });
});

test("a browser without a name is called what it says about itself, also as an owner", () => {
  const rows = listed(object("client/browser-1", { type: ["client@1"], owner: "f1", description: "Windows, Edge" }), object("browser-1/panel", { owner: "browser-1", name: "Panel" }));
  expect(rows.map(({ name, owner }) => [name, owner])).toEqual([["Panel", "Windows, Edge"], ["Windows, Edge", "f1"]]);
});

test("the system objects are marked", () => {
  const rows = listOf(Object.fromEntries([object("hue/lamp"), object("client/tablet", { owner: "f1" })]), typeNamesIn(() => undefined), ({ owner }) => owner === "f1");
  expect(rows.map(({ id, isSystem }) => [id, isSystem])).toEqual([["client/tablet", true], ["hue/lamp", false]]);
});

test("objects that are offline are marked, and types, clients and plugins are listed too", () => {
  const rows = listed(object("hue/lost", { name: "Lost", online: false }), object("type/lamp@1", { type: ["type@1"], owner: "f1" }), object("client/tablet", { type: ["client@1"], owner: "f1" }));
  expect(rows.find(({ id }) => id === "hue/lost")).toMatchObject({ online: false });
  expect(rows.map(({ id }) => id)).toEqual(["client/tablet", "hue/lost", "type/lamp@1"]);
});

test("the rows are sorted by name, without regard to capitals, and numbers count as numbers", () => {
  const rows = listed(object("hue/3", { name: "window 10" }), object("hue/1", { name: "Window 2" }), object("hue/2", { name: "ceiling" }));
  expect(rows.map(({ name }) => name)).toEqual(["ceiling", "Window 2", "window 10"]);
});

test("the list says where an object belongs by the tag that the app names, and what it is when nothing says where", () => {
  const lamp = { types: ["light@1", "switchable@1"], tags: {}, userTags: {} };
  expect(placeOf({ ...lamp, tags: { room: ["Hall"] } }, "room")).toBe("Hall");
  // A user knows better than the owner of the object.
  expect(placeOf({ ...lamp, tags: { room: ["Hall"] }, userTags: { room: ["Study", "Attic"] } }, "room")).toBe("Study, Attic");
  expect(placeOf(lamp, "room")).toBe("light@1");
  expect(placeOf({ ...lamp, tags: { room: ["Hall"], project: ["Website"] } }, "project")).toBe("Website");
  expect(placeOf({ ...lamp, tags: { room: ["Hall"] } }, undefined)).toBe("light@1");
  expect(placeOf({ ...lamp, types: [] }, "room")).toBe("");
});

test("the top of an object says its type name, how many other types it has, and where it is", () => {
  const source = { types: ["notification-source@1"], tags: {}, userTags: {} };
  expect(summaryOf(source, "room")).toBe("notification-source@1");
  expect(summaryOf({ ...source, types: ["light@1", "switchable@1", "device@1"], tags: { room: ["Hall"] } }, "room")).toBe("light@1 +2 · Hall");
  expect(summaryOf({ ...source, types: [] }, "room")).toBe("");
});

test("a type belongs to the plugin that its name begins with, and one without a plugin is shared", () => {
  const type = (id: string): [string, ListedObject] => [id, { id, type: ["type@1"], owner: "f1", online: true }];
  const rows = listOf(Object.fromEntries([type("type/hue.bridge@1"), type("value-type/hue.mood@1"), type("type/gone.bell@1"), type("type/lamp@1"), ["plugin/hue", { id: "plugin/hue", type: ["plugin@1"], owner: "f1", online: true, name: "Philips Hue" }]]), typeNamesIn(() => undefined));
  const belongsTo = Object.fromEntries(rows.map((row) => [row.id, row.belongsTo]));
  expect(belongsTo).toEqual({
    "type/hue.bridge@1": { id: "hue", title: "Philips Hue" },
    "value-type/hue.mood@1": { id: "hue", title: "Philips Hue" },
    "type/gone.bell@1": { id: "gone", title: "gone" },
    "type/lamp@1": "shared",
    "plugin/hue": undefined,
  });
});

import { expect, test } from "bun:test";
import { listOf, placeOf, titleOfTag, type ListedObject } from "../src/ui/objects.ts";

function object(id: string, data: Partial<ListedObject> = {}): [string, ListedObject] {
  return [id, { id, type: ["light@1"], owner: "hue", online: true, ...data }];
}

const listed = (...objects: [string, ListedObject][]) => listOf(Object.fromEntries(objects));

test("each object is listed with its name, ID, types and owner, and nothing else", () => {
  const rows = listed(object("hue/reading", { name: "Reading lamp", type: ["light@1", "lamp@1"], tags: { room: ["living room"] } }));
  expect(rows).toEqual([{ id: "hue/reading", name: "Reading lamp", description: "", types: ["light@1", "lamp@1"], owner: "hue", ownerId: "hue", online: true, tags: { room: ["living room"] }, userTags: {} }]);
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

test("objects that are offline are marked, and types, clients and plugins are listed too", () => {
  const rows = listed(object("hue/lost", { name: "Lost", online: false }), object("type/lamp@1", { type: ["type@1"], owner: "f1" }), object("client/tablet", { type: ["client@1"], owner: "f1" }));
  expect(rows.find(({ id }) => id === "hue/lost")).toMatchObject({ online: false });
  expect(rows.map(({ id }) => id)).toEqual(["client/tablet", "hue/lost", "type/lamp@1"]);
});

test("the rows are sorted by name, without regard to capitals, and numbers count as numbers", () => {
  const rows = listed(object("hue/3", { name: "window 10" }), object("hue/1", { name: "Window 2" }), object("hue/2", { name: "ceiling" }));
  expect(rows.map(({ name }) => name)).toEqual(["ceiling", "Window 2", "window 10"]);
});

test("the list says where an object is, and what it is when nothing says where", () => {
  const lamp = { types: ["light@1", "switchable@1"], tags: {}, userTags: {} };
  expect(placeOf({ ...lamp, tags: { room: ["Hall"] } })).toBe("Hall");
  // A user knows better than the owner of the object.
  expect(placeOf({ ...lamp, tags: { room: ["Hall"] }, userTags: { room: ["Study", "Attic"] } })).toBe("Study, Attic");
  expect(placeOf(lamp)).toBe("light@1");
  expect(placeOf({ ...lamp, types: [] })).toBe("");
});

test("the name of a tag is shown as words", () => {
  expect(titleOfTag("connected-via")).toBe("Connected via");
  expect(titleOfTag("room")).toBe("Room");
  expect(titleOfTag("softwareVersion")).toBe("Software version");
});

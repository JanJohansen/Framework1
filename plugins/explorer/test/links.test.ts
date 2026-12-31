import { expect, test } from "bun:test";
import { typeNamesIn } from "@f1/sdk";
import { endsOf, factsOf, linksTo } from "../src/ui/links.ts";
import type { ObjectRow } from "../src/ui/objects.ts";

/** A row of the table, with only what the links need changed from the defaults. */
function row(id: string, changes: Partial<ObjectRow> = {}): ObjectRow {
  return { id, name: id, description: "", types: [], typeTitles: (changes.types ?? []).map(typeNamesIn(() => undefined).one), owner: "", ownerId: "", online: true, isSystem: false, tags: {}, userTags: {}, ...changes };
}

const rows = [
  row("type/light@1", { types: ["type@1"] }),
  row("plugin/explorer", { name: "Explorer", types: ["plugin@1"] }),
  row("client/hub-client", { name: "Hub", types: ["client@1"] }),
  row("hub/meter", { name: "Meter", types: ["light@1"], ownerId: "hub-client", owner: "Hub" }),
  row("hub/desk", { name: "Desk lamp", types: ["light@1"], ownerId: "hub-client", owner: "Hub", tags: { device: ["hub/meter"], room: ["study"] } }),
  row("explorer/view", { name: "View", ownerId: "explorer", owner: "Explorer" }),
  row("hub/lamp-1", { types: ["light@1"], ownerId: "hub-client", tags: { hub: ["hub/desk"] } }),
];
const byId = new Map(rows.map((item) => [item.id, item]));

test("the facts of an object are its tags, its type and its owner, with a link where one is an object", () => {
  const desk = rows.find(({ id }) => id === "hub/desk")!;
  expect(factsOf(desk, byId)).toEqual([
    { title: "Device", values: [{ text: "Meter", id: "hub/meter" }] },
    { title: "Room", values: [{ text: "study" }] },
    { title: "Type", values: [{ text: "Light", hint: "light@1", id: "type/light@1" }] },
    { title: "Owner", values: [{ text: "Hub", id: "client/hub-client" }] },
  ]);
});

test("the owner of an object of a plugin is the object of the plugin", () => {
  const view = rows.find(({ id }) => id === "explorer/view")!;
  expect(factsOf(view, byId)).toEqual([{ title: "Owner", values: [{ text: "Explorer", id: "plugin/explorer" }] }]);
});

test("what is not an object is only a text, and an object does not link to itself", () => {
  const lonely = row("hub/lonely", { types: ["unknown@1"], ownerId: "missing", owner: "missing", tags: { room: ["missing"], self: ["hub/lonely"] } });
  expect(factsOf(lonely, byId)).toEqual([
    { title: "Room", values: [{ text: "missing" }] },
    { title: "Self", values: [{ text: "hub/lonely" }] },
    { title: "Type", values: [{ text: "Unknown", hint: "unknown@1" }] },
    { title: "Owner", values: [{ text: "missing" }] },
  ]);
});

test("from a type, the objects of that type are listed, and from any object, what it owns and what has its ID in a tag", () => {
  const type = rows.find(({ id }) => id === "type/light@1")!;
  expect(linksTo(type, rows)).toEqual([{ title: "Objects of this type", ids: ["hub/meter", "hub/desk", "hub/lamp-1"] }]);

  const client = rows.find(({ id }) => id === "client/hub-client")!;
  expect(linksTo(client, rows)).toEqual([{ title: "Objects it owns", ids: ["hub/meter", "hub/desk", "hub/lamp-1"] }]);

  const meter = rows.find(({ id }) => id === "hub/meter")!;
  expect(linksTo(meter, rows)).toEqual([{ title: "Objects with it in a tag", ids: ["hub/desk"] }]);
});

test("a plugin lists the objects it owns, which name it without the prefix", () => {
  const explorer = rows.find(({ id }) => id === "plugin/explorer")!;
  expect(linksTo(explorer, rows)).toEqual([{ title: "Objects it owns", ids: ["explorer/view"] }]);
});

test("a tag of the user that names an object is a link too, from both sides", () => {
  const lamp = row("hub/lamp-2", { name: "Lamp", userTags: { "belongs-to": ["hub/meter"], mood: ["calm"] } });
  expect(factsOf(lamp, byId)[0]).toEqual({ title: "User belongs to", values: [{ text: "Meter", id: "hub/meter" }] });
  // The other tags of the user are in a part of their own, where they can be changed.
  expect(factsOf(lamp, byId).some(({ title }) => title === "User mood")).toBe(false);
  expect(linksTo(rows.find(({ id }) => id === "hub/meter")!, [...rows, lamp])).toEqual([{ title: "Objects with it in a tag", ids: ["hub/desk", "hub/lamp-2"] }]);
});

test("a link between two objects shows its two ends, and is found from both", () => {
  const link = row("flow/night/l1", { name: "link", types: ["link@1"], tags: { links: ["hub/desk", "hub/gone"], flow: ["night"] } });
  expect(factsOf(link, byId).map(({ title }) => title)).toEqual(["Flow", "Type", "Owner"]);
  expect(endsOf({ from: "hub/desk:outputs.on", to: "hub/gone:calls.blink" }, byId)).toEqual([
    { title: "From", values: [{ text: "Desk lamp, output on", id: "hub/desk", hint: "hub/desk:outputs.on" }] },
    { title: "To", values: [{ text: "hub/gone, call blink", hint: "hub/gone:calls.blink" }] },
  ]);
  expect(endsOf({}, byId)).toEqual([]);
  const desk = rows.find(({ id }) => id === "hub/desk")!;
  expect(linksTo(desk, [...rows, link])).toEqual([{ title: "Objects with it in a tag", ids: ["hub/lamp-1"] }, { title: "Links", ids: ["flow/night/l1"] }]);
});

test("a type says which plugin it belongs to, or that it is shared, and the plugin lists its types", () => {
  const view = row("type/explorer.view@1", { types: ["type@1"], owner: "Framework1", ownerId: "f1", belongsTo: { id: "explorer", title: "Explorer" } });
  const gone = row("type/gone.bell@1", { types: ["type@1"], ownerId: "f1", belongsTo: { id: "gone", title: "gone" } });
  const shared = row("type/lamp@1", { types: ["type@1"], ownerId: "f1", belongsTo: "shared" });
  const belongsTo = (object: ObjectRow) => factsOf(object, byId).find(({ title }) => title === "Belongs to")?.values;
  expect(belongsTo(view)).toEqual([{ text: "Explorer", id: "plugin/explorer" }]);
  expect(belongsTo(gone)).toEqual([{ text: "gone" }]);
  expect(belongsTo(shared)).toEqual([{ text: "Shared", hint: "It belongs to no plugin, and any of them can use it" }]);
  expect(belongsTo(rows.find(({ id }) => id === "hub/desk")!)).toBeUndefined();
  // F1 is still the owner.
  expect(factsOf(view, byId).at(-1)).toEqual({ title: "Owner", values: [{ text: "Framework1" }] });
  expect(linksTo(rows.find(({ id }) => id === "plugin/explorer")!, [...rows, view, gone, shared])).toEqual([
    { title: "Objects it owns", ids: ["explorer/view"] },
    { title: "Types that belong to it", ids: ["type/explorer.view@1"] },
  ]);
});

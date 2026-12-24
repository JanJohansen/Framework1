import { expect, test } from "bun:test";
import { linksFrom, linksTo } from "../src/ui/links.ts";
import type { ObjectRow } from "../src/ui/objects.ts";

/** A row of the table, with only what the links need changed from the defaults. */
function row(id: string, changes: Partial<ObjectRow> = {}): ObjectRow {
  return { id, name: id, description: "", types: [], owner: "", ownerId: "", online: true, tags: {}, userTags: {}, ...changes };
}

const rows = [
  row("type/light@1", { types: ["type@1"] }),
  row("plugin/explorer", { name: "Explorer", types: ["plugin@1"] }),
  row("client/hub-client", { name: "Hub", types: ["client@1"] }),
  row("hub/meter", { name: "Meter", types: ["light@1"], ownerId: "hub-client", owner: "Hub" }),
  row("hub/desk", { name: "Desk lamp", types: ["light@1"], ownerId: "hub-client", tags: { device: ["hub/meter"], room: ["study"] } }),
  row("explorer/view", { name: "View", ownerId: "explorer", owner: "Explorer" }),
  row("hub/lamp-1", { types: ["light@1"], ownerId: "hub-client", tags: { hub: ["hub/desk"] } }),
];
const byId = new Map(rows.map((item) => [item.id, item]));

test("the links from an object are its type, its owner, and each tag value that is the ID of an object", () => {
  const desk = rows.find(({ id }) => id === "hub/desk")!;
  expect(linksFrom(desk, byId)).toEqual([
    { title: "Type", ids: ["type/light@1"] },
    { title: "Owner", ids: ["client/hub-client"] },
    { title: "Tag device", ids: ["hub/meter"] },
  ]);
});

test("the owner of a plugin is its plugin object, and a tag value that is not an ID leads nowhere", () => {
  const view = rows.find(({ id }) => id === "explorer/view")!;
  expect(linksFrom(view, byId)).toEqual([{ title: "Owner", ids: ["plugin/explorer"] }]);
});

test("a link to a missing object is not made, and an object does not link to itself", () => {
  const lonely = row("hub/lonely", { types: ["unknown@1"], ownerId: "missing", tags: { room: ["missing"], self: ["hub/lonely"] } });
  expect(linksFrom(lonely, byId)).toEqual([]);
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

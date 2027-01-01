import { expect, test } from "bun:test";
import { typeNamesIn } from "@f1/sdk";
import { filterRows, groupsOf, linkKeysOf, type Query } from "../src/ui/filters.ts";
import { listOf, type ListedObject, type ObjectRow } from "../src/ui/objects.ts";

/** An object with the given values. The owner "hue" is a plugin, whose object is called "Hue", so its owner is shown as that. */
function object(id: string, data: Partial<ListedObject> = {}): [string, ListedObject] {
  return [id, { id, type: ["light@1"], owner: "hue", online: true, ...data }];
}

/** Every type has the name that is made from its ID. */
const typeNames = typeNamesIn(() => undefined);
const rowsOf = (...objects: [string, ListedObject][]): ObjectRow[] => listOf({ ...Object.fromEntries(objects), "plugin/hue": { id: "plugin/hue", type: ["plugin@1"], owner: "f1", online: true, name: "Hue" } }, typeNames);

const none: Query = { selection: {}, search: "" };
const namesOf = (rows: ObjectRow[]) => rows.map(({ name }) => name);

/** The values of a group, as the left panel shows them: label, and how many objects there would be with it. */
function valuesOf(rows: ObjectRow[], query: Query, title: string) {
  const group = groupsOf(rows, query).find((group) => group.title === title);
  return group?.values.filter(({ count }) => count! > 0).map(({ name, count }) => [name, count]);
}

const home = rowsOf(
  object("hue/reading", { name: "Reading lamp", type: ["light@1", "lamp@1"], tags: { room: ["living room"] } }),
  object("hue/ceiling", { name: "Ceiling", type: ["light@1"], tags: { room: ["kitchen", "hall"], floor: ["1"] } }),
  object("hue/outlet", { name: "Outlet", type: ["outlet@1"], tags: { room: ["kitchen"] } }),
  object("sonos/speaker", { name: "Speaker", type: ["speaker@1"], owner: "sonos", tags: { room: ["living room"] } }),
);

test("there is a group for the owner, one for the type and one for each tag with few values", () => {
  expect(groupsOf(home, none).map(({ title }) => title)).toEqual(["Type", "Owner", "Floor", "Room"]);
});

test("the tag that the app groups by is the first filter, if anything has it", () => {
  expect(groupsOf(home, none, { groupBy: "room" }).map(({ title }) => title)).toEqual(["Room", "Type", "Owner", "Floor"]);
  expect(groupsOf(home, none, { groupBy: "project" }).map(({ title }) => title)).toEqual(["Type", "Owner", "Floor", "Room"]);
});

test("a tag with a different value for nearly every object gets no group, and the Explorer knows no names of tags", () => {
  const devices = Array.from({ length: 30 }, (_, number) => object(`hue/entity-${number}`, { name: `Entity ${number}`, tags: { device: [`device-${number}`], room: ["hall"] } }));
  const titles = groupsOf(rowsOf(...devices), none).map(({ title }) => title);
  expect(titles).toEqual(["Type", "Owner", "Room"]);
});

test("a tag with more than 50 values gets no group, even when they are shared", () => {
  const shelves = Array.from({ length: 120 }, (_, number) => object(`hue/book-${number}`, { name: `Book ${number}`, tags: { shelf: [`shelf ${number % 60}`] } }));
  expect(groupsOf(rowsOf(...shelves), none).map(({ title }) => title)).toEqual(["Type", "Owner"]);
});

test("the number beside a value is how many objects there would be with it, given the other groups and the search", () => {
  expect(valuesOf(home, none, "Room")).toEqual([
    ["hall", 1],
    ["kitchen", 2],
    ["living room", 2],
  ]);
  expect(valuesOf(home, { selection: { type: ["light@1"] }, search: "" }, "Room")).toEqual([
    ["hall", 1],
    ["kitchen", 1],
    ["living room", 1],
  ]);
  expect(valuesOf(home, { selection: {}, search: "speaker" }, "Room")).toEqual([["living room", 1]]);
});

test("a value that gives nothing now has the count 0", () => {
  // The plugin itself is an object too, and is owned by F1, which has nothing with the hall.
  expect(valuesOf(home, { selection: { "tag:room": ["hall"] }, search: "" }, "Owner")).toEqual([["Hue", 1]]);
  const rooms = groupsOf(home, { selection: { "tag:room": ["hall"] }, search: "outlet" }).find(({ title }) => title === "Room")!;
  expect(rooms.values.map(({ name, count }) => [name, count])).toEqual([["hall", 0], ["kitchen", 1], ["living room", 0]]);
});

test("values in a group are alternatives, and groups must all fit", () => {
  expect(namesOf(filterRows(home, { selection: { "tag:room": ["kitchen", "hall"] }, search: "" }))).toEqual(["Ceiling", "Outlet"]);
  expect(namesOf(filterRows(home, { selection: { "tag:room": ["kitchen"], type: ["light@1"] }, search: "" }))).toEqual(["Ceiling"]);
  expect(namesOf(filterRows(home, { selection: { "tag:room": ["living room"], owner: ["sonos"] }, search: "" }))).toEqual(["Speaker"]);
  expect(namesOf(filterRows(home, { selection: { "tag:room": ["living room"], owner: ["sonos"], type: ["light@1"] }, search: "" }))).toEqual([]);
});

test("the search needs every word to be found somewhere, in any order, and matches in the name come first", () => {
  expect(namesOf(filterRows(home, { selection: {}, search: "light kitchen" }))).toEqual(["Ceiling"]);
  expect(namesOf(filterRows(home, { selection: {}, search: "kitchen ceiling" }))).toEqual(["Ceiling"]);
  expect(namesOf(filterRows(home, { selection: {}, search: "kitchen" }))).toEqual(["Ceiling", "Outlet"]);
  expect(namesOf(filterRows(home, { selection: {}, search: "living" }))).toEqual(["Reading lamp", "Speaker"]);
  // The room of the outlet and of the ceiling is the kitchen, but only the name of the ceiling says so.
  const named = rowsOf(object("hue/a", { name: "Kitchen light" }), object("hue/b", { name: "Hall light", tags: { room: ["kitchen"] } }), object("hue/c", { name: "Kitchen fan" }));
  expect(namesOf(filterRows(named, { selection: {}, search: "kitchen" }))).toEqual(["Kitchen fan", "Kitchen light", "Hall light"]);
});

test("the search looks in the name, ID, types, tags and owner, without regard to capitals", () => {
  expect(namesOf(filterRows(home, { selection: {}, search: "HUE/CEILING" }))).toEqual(["Ceiling"]);
  expect(namesOf(filterRows(home, { selection: {}, search: "lamp@1" }))).toEqual(["Reading lamp"]);
  expect(namesOf(filterRows(home, { selection: {}, search: "hall" }))).toEqual(["Ceiling"]);
  expect(namesOf(filterRows(home, { selection: {}, search: "hue" }))).toEqual(["Hue", "Ceiling", "Outlet", "Reading lamp"]);
  expect(namesOf(filterRows(home, { selection: {}, search: "sonos" }))).toEqual(["Speaker"]);
});

test("with nothing chosen and nothing searched, every object is shown", () => {
  expect(filterRows(home, none)).toHaveLength(5);
});

test("filters and search work together", () => {
  expect(namesOf(filterRows(home, { selection: { "tag:room": ["kitchen"] }, search: "light" }))).toEqual(["Ceiling"]);
});

test("a large home is filtered and counted without looking at an object more than a few times", () => {
  let looks = 0;
  const all = rowsOf(
    ...Array.from({ length: 3000 }, (_, number) => object(`hue/lamp-${number}`, { name: `Lamp ${number}`, type: [number % 2 ? "light@1" : "outlet@1"], tags: { room: [`room ${number % 30}`], floor: [`${number % 4}`] } })),
  );
  // How long it takes depends on the computer, and how much it does depends only on the code.
  const many = all.map((row) => new Proxy(row, { get: (from, name) => (looks++, Reflect.get(from, name)) }));
  const shown = filterRows(many, { selection: { "tag:room": ["room 3", "room 4"], "tag:floor": ["1"] }, search: "lamp 1" });
  groupsOf(many, { selection: { type: ["light@1"] }, search: "lamp" });
  expect(looks / many.length).toBeLessThan(50);
  expect(shown.length).toBeGreaterThan(0);
});

test("user tags get their own group, apart from the owner's tags, and the filter and the search find by them", () => {
  const rows = rowsOf(
    object("hue/a", { tags: { room: ["kitchen"] }, userTags: { zone: ["upstairs"] } }),
    object("hue/b", { userTags: { zone: ["upstairs"] } }),
    object("hue/c", { userTags: { zone: ["cellar"] } }),
  );
  expect(valuesOf(rows, none, "User zone")).toEqual([
    ["cellar", 1],
    ["upstairs", 2],
  ]);
  expect(valuesOf(rows, none, "Room")).toEqual([["kitchen", 1]]);
  expect(namesOf(filterRows(rows, { selection: { "user:zone": ["upstairs"] }, search: "" }))).toEqual(["hue/a", "hue/b"]);
  expect(filterRows(rows, { selection: {}, search: "cellar" }).map(({ id }) => id)).toEqual(["hue/c"]);
});

test("a tag whose values are other objects gets no group, since it is a link", () => {
  const rows = rowsOf(object("hue/strip", { name: "Power strip" }), object("hue/outlet", { tags: { "connected-via": ["hue/strip", "hue/gone"], room: ["hall"] }, userTags: { near: ["hue/strip"] } }));
  expect(groupsOf(rows, none).map(({ title }) => title)).toEqual(["Type", "Owner", "Room"]);
});

test("a tag that leads to other objects gets no group in a list without those objects either", () => {
  const rows = rowsOf(object("hue/bridge"), ...["a", "b", "c"].map((name) => object(`hue/${name}`, { tags: { "connected-via": ["hue/bridge"], room: ["hall"] } })));
  const behindTheBridge = rows.filter(({ tags }) => tags["connected-via"]);
  expect(groupsOf(behindTheBridge, none, { links: linkKeysOf(rows) }).map(({ title }) => title)).toEqual(["Type", "Owner", "Room"]);
});

const lamps = rowsOf(
  object("hue/1", { name: "Reading lamp", tags: { room: ["Living room"] } }),
  object("hue/2", { name: "Lampshade", tags: { room: ["Room for living"] } }),
  object("hue/3", { name: "Lamp", tags: { room: ["Hall"], floor: ["living"] } }),
);
const found = (search: string) => namesOf(filterRows(lamps, { selection: {}, search }));

test("a word in double quotes is found only as a whole word", () => {
  expect(found("lamp")).toEqual(["Lamp", "Lampshade", "Reading lamp"]);
  expect(found('"lamp"')).toEqual(["Lamp", "Reading lamp"]);
  expect(found('"LAMP"')).toEqual(["Lamp", "Reading lamp"]);
  expect(found('"lam"')).toEqual([]);
});

test("several words in double quotes are found next to each other in that order, and in one text", () => {
  expect(found('"living room"')).toEqual(["Reading lamp"]);
  expect(found("living room")).toEqual(["Lampshade", "Reading lamp"]);
});

test("words with and without quotes are combined, and all of them must be found", () => {
  expect(found('"lamp" read')).toEqual(["Reading lamp"]);
  expect(found('hall "lamp" "hue/3"')).toEqual(["Lamp"]);
  expect(found('"lamp" shade')).toEqual([]);
});

test("a quote that is not closed yet counts as if it were not there", () => {
  expect(found('"')).toHaveLength(4);
  expect(found('""')).toHaveLength(4);
  expect(found('"lam')).toEqual(["Lamp", "Lampshade", "Reading lamp"]);
  expect(found('"lamp" "liv')).toEqual(["Lamp", "Reading lamp"]);
});

test("letters outside English are parts of words, and signs are found as they are", () => {
  const rows = rowsOf(object("hue/1", { name: "Køkken" }), object("hue/2", { name: "K (old)" }));
  expect(namesOf(filterRows(rows, { selection: {}, search: '"k"' }))).toEqual(["K (old)"]);
  expect(namesOf(filterRows(rows, { selection: {}, search: '"(old)"' }))).toEqual(["K (old)"]);
});

test("the filter for types has type names, with the display name as a hint, and the search finds both", () => {
  const rows = listOf(Object.fromEntries([object("hue/a", { type: ["dimmable-light@1", "hue.scene@2"] }), object("x/b", { type: ["hue.dial@1"] }), object("x/c", { type: ["ikea.dial@1"] })]), typeNames);
  const types = groupsOf(rows, { selection: {}, search: "" }).find(({ title }) => title === "Type")!;
  expect(types.values.map(({ name, hint }) => [name, hint])).toEqual([
    ["dimmable-light@1", "Dimmable light"],
    ["hue.dial@1", "Dial"],
    ["hue.scene@2", "Scene"],
    ["ikea.dial@1", "Dial"],
  ]);
  expect(filterRows(rows, { selection: {}, search: '"dimmable light"' }).map(({ id }) => id)).toEqual(["hue/a"]);
});

test("what is chosen is still there when no object has it any more, so that it can be left again", () => {
  const rows = rowsOf(["hue/lamp", { id: "hue/lamp", type: ["light@1"], owner: "hue", online: true, tags: { room: ["kitchen"] } }]);
  const groups = groupsOf(rows, { selection: { owner: ["browser-1"], "tag:floor": ["2"] }, search: "" });
  expect(groups.find(({ key }) => key === "owner")?.values).toContainEqual({ value: "browser-1", name: "browser-1", count: 0 });
  expect(groups.find(({ key }) => key === "tag:floor")).toEqual({ key: "tag:floor", title: "Floor", several: true, values: [{ value: "2", name: "2", count: 0 }] });
});

test("the filter for owner has a type of a plugin under that plugin, and a shared one under F1", () => {
  const rows = rowsOf(object("hue/lamp"), ...["type/hue.bridge@1", "type/gone.bell@1", "type/lamp@1"].map((id) => object(id, { type: ["type@1"], owner: "f1" })));
  // F1 has the plugin itself and the shared type.
  expect(valuesOf(rows, none, "Owner")).toEqual([["f1", 2], ["gone", 1], ["Hue", 2]]);
  expect(filterRows(rows, { selection: { owner: ["hue"] }, search: "" }).map(({ id }) => id)).toEqual(["hue/lamp", "type/hue.bridge@1"]);
});

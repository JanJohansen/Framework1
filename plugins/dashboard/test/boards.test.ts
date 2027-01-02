import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startBoards } from "../src/plugin-server/boards.ts";
import { boardTree, type BoardTree, type Layout } from "../src/types/layout.ts";

// Dashboards, against the real hub.
const lamp = { key: "c1", x: 0, y: 0, width: 12, height: 8, type: "object", object: "hue/lamp-3", ports: ["on"], hides: ["heading"] } as const;
const kitchen: Layout = {
  screen: "computer",
  format: "16:9",
  columns: 48,
  cards: [lamp, { key: "c2", x: 12, y: 0, width: 8, height: 8, type: "value", object: "hue/sensor", output: "temperature", hidesGraph: true }, { key: "c4", x: 20, y: 0, width: 8, height: 8, type: "value", object: "hue/plug", output: "power", gauge: { min: 0, max: 2000 } }, { key: "c3", x: 0, y: 8, width: 48, height: 4, type: "heading", text: "Upstairs" }, { key: "c5", x: 28, y: 0, width: 8, height: 4, type: "page-link", to: "#/dashboard/board-2", name: "Attic", icon: "stairs", textSize: "large" }, { key: "c6", x: 0, y: 12, width: 48, height: 6, type: "group", find: { type: "light@1", tags: { room: "Kitchen" } }, leavesOut: ["hue/lamp-4"], each: { width: 12, height: 8, ports: ["on"], look: "generic" }, headings: "room" }],
};

let hub: TestHub;
let plugin: Client;
let administrator: Client;
beforeEach(async () => {
  hub = await startTestHub({ approveAll: false, plugins: ["dashboard"], pluginSecret: "made-up" });
  plugin = await hub.connect("dashboard", { secret: "made-up" });
  await startBoards(plugin);
  administrator = await hub.connect("owner", { secret: "another", onWaiting: async (_, enter) => enter(await hub.createAdministratorCode()) });
});
afterEach(() => hub.stop());

const ask = (address: string, given: object = {}, client = administrator) => client.call(address, given as never) as Promise<string>;
const create = (name: string, layout?: unknown, inside?: string) => ask("dashboard/dashboards:calls.create", { name, ...(layout !== undefined && { layout }), ...(inside !== undefined && { inside }) });
const boardOf = async (id: string) => (await administrator.get(id)) as LiveObject;
const problemOf = (asked: Promise<unknown>) => asked.then(() => "nothing", (error: Error) => error.message);
const drawn = (tree: BoardTree): string => tree.map((item) => (boardTree.isFolder(item) ? `${item.name}(${drawn(item.items)})` : item.board)).join(" ");
const treeNow = async () => drawn((await boardOf("dashboard/dashboards")).outputs.tree!.value as BoardTree);

async function restart() {
  plugin.close();
  plugin = await hub.connect("dashboard", { secret: "made-up" });
  await startBoards(plugin);
}

test("a dashboard is made empty or as a copy, and is there after a restart", async () => {
  const folder = await ask("dashboard/dashboards:calls.addFolder", { name: "Home" });
  expect([await create(" Living room "), await create("Kitchen", kitchen, folder)]).toEqual(["dashboard/board-1", "dashboard/board-2"]);
  await restart();
  expect(await boardOf("dashboard/board-1")).toMatchObject({ name: "Living room", type: ["dashboard.board@1"], outputs: { layout: { value: { screen: "computer", format: "16:9", columns: 48, cards: [] } } } });
  expect((await boardOf("dashboard/board-2")).outputs.layout!.value).toEqual(kitchen);
  expect(await treeNow()).toBe("Home(dashboard/board-2) dashboard/board-1");
});

test("what is saved replaces all that was there, and a number is not used again", async () => {
  const board = await create("Kitchen", kitchen);
  const after: Layout = { screen: "phone", format: "9:19.5", columns: 16, cards: [{ key: "c1", x: 0, y: 0, width: 8, height: 3, type: "object", object: "hue/lamp-3" }] };
  await ask(`${board}:calls.save`, { layout: after });
  expect((await boardOf(board)).outputs.layout!.value).toEqual(after);
  await ask(`${board}:calls.rename`, { name: "Upstairs" });
  expect((await boardOf(board)).name).toBe("Upstairs");
  await ask(`${board}:calls.remove`);
  expect(await treeNow()).toBe("");
  await restart();
  expect(await create("New")).toBe("dashboard/board-2");
});

test("only an administrator changes anything, and everybody sees it", async () => {
  const board = await create("Kitchen", kitchen);
  const visitor = await hub.connect("visitor", { secret: "third", onWaiting: () => void administrator.call("client/visitor:calls.approve") });
  expect(((await visitor.get(board)) as LiveObject).outputs.layout!.value).toEqual(kitchen);
  for (const [address, given] of [["dashboard/dashboards:calls.create", { name: "Mine" }], ["dashboard/dashboards:calls.addFolder", { name: "Mine" }], [`${board}:calls.save`, { layout: kitchen }], [`${board}:calls.rename`, { name: "Mine" }], [`${board}:calls.remove`, {}]] as const) {
    expect(await problemOf(ask(address, given, visitor))).toContain("needs the access level Change");
  }
  expect(await treeNow()).toBe(board);
});

test("what is no dashboard is refused in words, and changes nothing", async () => {
  const board = await create("Kitchen", kitchen);
  const problemWith = (layout: unknown) => problemOf(ask(`${board}:calls.save`, { layout }));
  const withCard = (card: object) => problemWith({ screen: "computer", columns: 48, cards: [{ ...lamp, ...card }] });
  expect(await problemWith("nonsense")).toContain("must have a screen and a list of cards");
  expect(await problemWith({ screen: "watch", cards: [] })).toContain("phone, tablet or computer");
  expect(await problemWith({ screen: "computer", columns: 48, cards: [lamp, { ...lamp, x: 24 }] })).toContain("same key");
  expect(await problemWith({ screen: "computer", columns: 48, cards: [lamp, { ...lamp, key: "c2", x: 8 }] })).toContain("overlap");
  expect(await withCard({ x: 40 })).toContain("outside");
  expect(await withCard({ width: 2 })).toContain("at least 3");
  expect(await problemWith({ screen: "computer", columns: 24, cards: [] })).toContain("48 columns");
  expect(await problemWith({ screen: "tablet", format: "21:9", cards: [] })).toContain("16:10, 10:16, 16:9");
  expect(await problemWith({ screen: "tablet", format: "10:16", columns: 32, cards: [] })).toContain("20 columns");
  expect(await withCard({ y: 0.5 })).toContain("whole numbers");
  expect(await withCard({ type: "camera" })).toContain("type");
  expect(await withCard({ object: "" })).toContain("object");
  expect(await withCard({ ports: [1] })).toContain("ports");
  expect(await withCard({ hides: ["name"] })).toContain("hides");
  expect(await withCard({ type: "value" })).toContain("output");
  expect(await withCard({ type: "value", output: "power", gauge: { min: 5, max: 5 } })).toContain("gauge");
  expect(await withCard({ type: "heading" })).toContain("text");
  expect(await withCard({ name: 5 })).toContain("name");
  expect(await withCard({ type: "page-link", to: "javascript:alert(1)" })).toContain("must lead to");
  expect(await withCard({ type: "page-link", icon: "toString" })).toContain("icon that does not exist");
  expect(await withCard({ type: "page-link", textSize: "40px" })).toContain("small, large, largest");
  const group = { type: "group", find: { type: "light@1" }, each: { width: 12, height: 8 } };
  expect(await withCard({ ...group, find: { type: 5 } })).toContain("what it finds");
  expect(await withCard({ ...group, find: { tags: { room: 5 } } })).toContain("must each have a text");
  expect(await withCard({ ...group, headings: 5 })).toContain("name of a tag");
  expect(await withCard({ ...group, each: { width: 2, height: 8 } })).toContain("from 3 to 48");
  expect(await withCard({ ...group, each: { width: 12, height: 8, hides: ["name"] } })).toContain("hides");
  expect(await withCard({ ...group, leavesOut: "hue/lamp" })).toContain("leaves out");
  expect((await boardOf(board)).outputs.layout!.value).toEqual(kitchen);
  // What does not belong in it is left out.
  await ask(`${board}:calls.save`, { layout: { screen: "computer", columns: 48, extra: 1, cards: [{ ...lamp, output: "on", extra: 1 }] } });
  expect((await boardOf(board)).outputs.layout!.value).toEqual({ screen: "computer", format: "16:9", columns: 48, cards: [lamp] });
});

test("a dashboard that was saved before the grid was finer is converted when the plugin starts", async () => {
  const board = await create("Kitchen", kitchen);
  plugin.close();
  plugin = await hub.connect("dashboard", { secret: "made-up" });
  plugin.announce(board.split("/")[1]!, { type: ["dashboard.board@1"], name: "Kitchen", persist: true, outputs: { layout: { value: { screen: "computer", cards: [{ ...lamp, x: 1, y: 1, width: 3, height: 2 }] } } } } as never);
  await Bun.sleep(100);
  await restart();
  expect((await boardOf(board)).outputs.layout!.value).toEqual({ screen: "computer", format: "16:9", columns: 48, cards: [{ ...lamp, x: 4, y: 4, width: 12, height: 8 }] });
});

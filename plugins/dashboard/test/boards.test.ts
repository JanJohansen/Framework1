import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startBoards } from "../src/plugin-server/boards.ts";
import { boardTree, type BoardTree, type Layout } from "../src/types/layout.ts";

// Dashboards, against the real hub.
const lamp = { key: "c1", x: 0, y: 0, width: 3, height: 2, kind: "object", object: "hue/lamp-3", ports: ["on"] } as const;
const kitchen: Layout = {
  screen: "computer",
  cards: [lamp, { key: "c2", x: 3, y: 0, width: 2, height: 2, kind: "value", object: "hue/sensor", output: "temperature", hidesGraph: true }, { key: "c4", x: 5, y: 0, width: 2, height: 2, kind: "value", object: "hue/plug", output: "power", gauge: { min: 0, max: 2000 } }, { key: "c3", x: 0, y: 2, width: 12, height: 1, kind: "heading", text: "Upstairs" }],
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
  expect(await boardOf("dashboard/board-1")).toMatchObject({ name: "Living room", type: ["dashboard.board@1"], outputs: { layout: { value: { screen: "computer", cards: [] } } } });
  expect((await boardOf("dashboard/board-2")).outputs.layout!.value).toEqual(kitchen);
  expect(await treeNow()).toBe("Home(dashboard/board-2) dashboard/board-1");
});

test("what is saved replaces all that was there, and a number is not used again", async () => {
  const board = await create("Kitchen", kitchen);
  const after: Layout = { screen: "phone", cards: [{ key: "c1", x: 0, y: 0, width: 2, height: 1, kind: "object", object: "hue/lamp-3" }] };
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
    expect(await problemOf(ask(address, given, visitor))).toContain("Only an administrator");
  }
  expect(await treeNow()).toBe(board);
});

test("what is no dashboard is refused in words, and changes nothing", async () => {
  const board = await create("Kitchen", kitchen);
  const problemWith = (layout: unknown) => problemOf(ask(`${board}:calls.save`, { layout }));
  const withCard = (card: object) => problemWith({ screen: "computer", cards: [{ ...lamp, ...card }] });
  expect(await problemWith("nonsense")).toContain("must have a screen and a list of cards");
  expect(await problemWith({ screen: "watch", cards: [] })).toContain("phone, tablet or computer");
  expect(await problemWith({ screen: "computer", cards: [lamp, { ...lamp, x: 6 }] })).toContain("same key");
  expect(await problemWith({ screen: "computer", cards: [lamp, { ...lamp, key: "c2", x: 2 }] })).toContain("overlap");
  expect(await withCard({ x: 10 })).toContain("outside");
  expect(await withCard({ width: 0 })).toContain("whole numbers");
  expect(await withCard({ y: 0.5 })).toContain("whole numbers");
  expect(await withCard({ kind: "camera" })).toContain("kind");
  expect(await withCard({ object: "" })).toContain("object");
  expect(await withCard({ ports: [1] })).toContain("ports");
  expect(await withCard({ kind: "value" })).toContain("output");
  expect(await withCard({ kind: "value", output: "power", gauge: { min: 5, max: 5 } })).toContain("gauge");
  expect(await withCard({ kind: "heading" })).toContain("text");
  expect(await withCard({ name: 5 })).toContain("name");
  expect((await boardOf(board)).outputs.layout!.value).toEqual(kitchen);
  // What does not belong in it is left out.
  await ask(`${board}:calls.save`, { layout: { screen: "computer", extra: 1, cards: [{ ...lamp, output: "on", extra: 1 }] } });
  expect((await boardOf(board)).outputs.layout!.value).toEqual({ screen: "computer", cards: [lamp] });
});

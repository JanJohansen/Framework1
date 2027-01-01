import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startBoards, type Boards } from "../src/plugin-server/boards.ts";
import type { Layout } from "../src/types/layout.ts";

// Nobody overwrites a dashboard without knowing, and what an agent has changed can be taken back.
const layoutWith = (...texts: string[]): Layout => ({ screen: "computer", format: "16:9", columns: 48, cards: texts.map((text, index) => ({ key: `c${index}`, x: 0, y: index * 4, width: 48, height: 4, type: "heading", text })) });

let hub: TestHub;
let plugin: Client;
let boards: Boards;
let user: Client;
beforeEach(async () => {
  hub = await startTestHub({ approveAll: false, plugins: ["dashboard"], pluginSecret: "made-up" });
  plugin = await hub.connect("dashboard", { secret: "made-up" });
  boards = await startBoards(plugin);
  user = await hub.connect("user", { secret: "another", onWaiting: async (_, enter) => enter(await hub.createAdministratorCode()) });
});
afterEach(() => hub.stop());

const create = (layout: Layout) => user.call("dashboard/dashboards:calls.create", { name: "Kitchen", layout }) as Promise<string>;
const outputsOf = async (id: string) => ((await user.get(id)) as LiveObject).outputs;
const textsOf = async (id: string) => ((await outputsOf(id)).layout!.value as Layout).cards.map((card) => (card.type === "heading" ? card.text : ""));
const problemOf = (asked: Promise<unknown>) => asked.then(() => "nothing", (error: Error) => error.message);

test("a layout that is based on an older version is refused, and one that does not say so replaces it", async () => {
  const board = await create(layoutWith("One"));
  expect((await outputsOf(board)).version!.value).toBe(1);
  await user.call(`${board}:calls.save`, { layout: layoutWith("Two"), basedOn: 1 });
  expect((await outputsOf(board)).version!.value).toBe(2);
  expect(await problemOf(user.call(`${board}:calls.save`, { layout: layoutWith("Three"), basedOn: 1 }))).toContain("has been changed since");
  expect(await textsOf(board)).toEqual(["Two"]);
  await user.call(`${board}:calls.save`, { layout: layoutWith("Three") });
  expect(await textsOf(board)).toEqual(["Three"]);
});

test("what was there before an agent began is brought back, however many times it has saved, also after a restart", async () => {
  const board = await create(layoutWith("Mine"));
  boards.saveForAgent(board, layoutWith("First try"));
  boards.saveForAgent(board, layoutWith("Second try"));
  expect(await textsOf(board)).toEqual(["Second try"]);
  expect((await outputsOf(board)).changedByAgent!.value).toMatchObject({ before: layoutWith("Mine") });
  plugin.close();
  plugin = await hub.connect("dashboard", { secret: "made-up" });
  boards = await startBoards(plugin);
  await user.call(`${board}:calls.bringBack`);
  expect(await textsOf(board)).toEqual(["Mine"]);
  expect(await outputsOf(board)).toMatchObject({ version: { value: 4 } });
  expect((await outputsOf(board)).changedByAgent).toBeUndefined();
  expect(await problemOf(user.call(`${board}:calls.bringBack`))).toContain("no previous version to restore");
});

test("the change of an agent stays when the user keeps it, or saves the dashboard", async () => {
  const board = await create(layoutWith("Mine"));
  boards.saveForAgent(board, layoutWith("Its own"));
  await user.call(`${board}:calls.keepChange`);
  expect((await outputsOf(board)).changedByAgent).toBeUndefined();
  expect(await textsOf(board)).toEqual(["Its own"]);
  boards.saveForAgent(board, layoutWith("Another"));
  await user.call(`${board}:calls.save`, { layout: layoutWith("Corrected") });
  expect((await outputsOf(board)).changedByAgent).toBeUndefined();
  expect(await textsOf(board)).toEqual(["Corrected"]);
});

test("a dashboard that an agent has made has nothing before it, also when the agent changes it", async () => {
  const board = boards.createForAgent("Garden", layoutWith("First"));
  boards.saveForAgent(board, layoutWith("Second"));
  expect(((await outputsOf(board)).changedByAgent!.value as object)).not.toHaveProperty("before");
  expect(await problemOf(user.call(`${board}:calls.bringBack`))).toContain("no previous version to restore");
  expect(() => boards.saveForAgent(board, layoutWith("Third"), 1)).toThrow("has been changed since");
  // The user has had it since yesterday.
  const { now } = Date;
  Date.now = () => now() + 24 * 3_600_000;
  try {
    boards.saveForAgent(board, layoutWith("Third"));
  } finally {
    Date.now = now;
  }
  await user.call(`${board}:calls.bringBack`);
  expect(await textsOf(board)).toEqual(["Second"]);
});

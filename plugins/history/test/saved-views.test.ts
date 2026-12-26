import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startSavedViews } from "../src/plugin-server/saved-views.ts";
import { isSameSeen, viewTree, type SeenHistory, type ViewTree } from "../src/types/saved-view.ts";

// Saved views, against the real hub.
const hour = 3_600_000;
const kitchen: SeenHistory = { shown: [{ object: "hue/lamp-3", output: "on" }, { object: "hue/sensor", output: "temperature" }], period: { length: 24 * hour } };
const christmas: SeenHistory = { shown: [{ object: "hue/oven", output: "power" }], period: { length: hour, to: 1_766_600_000_000 }, logsNumbers: true };

let hub: TestHub;
let plugin: Client;
/** Somebody who is approved, and no administrator. */
let visitor: Client;
beforeEach(async () => {
  hub = await startTestHub({ plugins: ["history"], pluginSecret: "made-up" });
  plugin = await hub.connect("history", { secret: "made-up" });
  await startSavedViews(plugin);
  visitor = await hub.connect("visitor");
});
afterEach(() => hub.stop());

const ask = (address: string, given: object = {}) => visitor.call(address, given as never) as Promise<string>;
const create = (name: string, view: unknown = kitchen, inside?: string) => ask("history/views:calls.create", { name, view, ...(inside !== undefined && { inside }) });
const viewOf = async (id: string) => (await visitor.get(id)) as LiveObject;
const problemOf = (asked: Promise<unknown>) => asked.then(() => "nothing", (error: Error) => error.message);
const drawn = (tree: ViewTree): string => tree.map((item) => (viewTree.isFolder(item) ? `${item.name}(${drawn(item.items)})` : item.view)).join(" ");
const treeNow = async () => drawn((await viewOf("history/views")).outputs.tree!.value as ViewTree);

/** As after an update of the plugin, or when F1 has been started again. */
async function restart() {
  plugin.close();
  plugin = await hub.connect("history", { secret: "made-up" });
  await startSavedViews(plugin);
}

test("anybody who is approved saves a view, which is there after a restart", async () => {
  const [first, second] = [await create(" Kitchen "), await create("Christmas", christmas)];
  expect([first, second]).toEqual(["history/view-1", "history/view-2"]);
  await restart();
  expect(await viewOf(first)).toMatchObject({ name: "Kitchen", type: ["history.view@1"], outputs: { view: { value: kitchen } } });
  expect((await viewOf(second)).outputs.view!.value).toEqual(christmas);
  expect(await treeNow()).toBe("history/view-1 history/view-2");
});

test("a view is changed and renamed, and one that is removed never gets its number back", async () => {
  await create("Kitchen");
  const second = await create("Christmas", christmas);
  await ask(`${second}:calls.save`, { view: kitchen });
  await ask(`${second}:calls.rename`, { name: "Winter" });
  expect((await viewOf(second)).name).toBe("Winter");
  // Exactly that: neither the end of the period nor the numbers in the log are left from before.
  expect((await viewOf(second)).outputs.view!.value).toEqual(kitchen);
  await ask(`${second}:calls.remove`);
  expect(await treeNow()).toBe("history/view-1");
  await restart();
  expect(await visitor.get(second).catch(() => undefined)).toBeUndefined();
  // An address that somebody has kept would otherwise lead to something else.
  expect(await create("New")).toBe("history/view-3");
});

test("views are organised in folders, which stay after a restart", async () => {
  const home = await ask("history/views:calls.addFolder", { name: "Home" });
  await create("Kitchen", kitchen, home);
  const other = await create("Other");
  await ask("history/views:calls.moveInTree", { item: other, inside: home, before: "history/view-1" });
  await restart();
  expect(await treeNow()).toBe("Home(history/view-2 history/view-1)");
});

test("what is no view is refused in words, and makes nothing", async () => {
  expect(await problemOf(create(" "))).toContain("must have a name");
  expect(await problemOf(create("Kitchen", { shown: [], period: { length: hour } }))).toContain("at least one output");
  expect(await problemOf(create("Kitchen", { shown: Array(9).fill(kitchen.shown[0]), period: { length: hour } }))).toContain("at most 8");
  expect(await problemOf(create("Kitchen", { shown: [{ object: "hue/lamp" }], period: { length: hour } }))).toContain("name of an output");
  expect(await problemOf(create("Kitchen", { ...kitchen, period: { length: 0 } }))).toContain("above 0");
  expect(await problemOf(create("Kitchen", { ...kitchen, period: { length: hour, to: "now" } }))).toContain("end of the period");
  expect(await problemOf(create("Kitchen", "nonsense"))).toContain("must have a list");
  expect(await problemOf(create("Kitchen", kitchen, "h7"))).toContain('no folder "h7"');
  expect(await treeNow()).toBe("");
  const view = await create("Kitchen", { ...kitchen, extra: 1 });
  expect((await viewOf(view)).outputs.view!.value).toEqual(kitchen);
  expect(await problemOf(ask(`${view}:calls.save`, { view: {} }))).toContain("must have a list");
});

test("two views are the same when one sees the same", () => {
  expect(isSameSeen(kitchen, structuredClone(kitchen))).toBe(true);
  expect(isSameSeen(kitchen, { ...kitchen, shown: kitchen.shown.toReversed() })).toBe(false);
  expect(isSameSeen(kitchen, { ...kitchen, period: { ...kitchen.period, to: 5 } })).toBe(false);
  expect(isSameSeen(kitchen, { ...kitchen, logsNumbers: true })).toBe(false);
});

test("the program that F1 starts keeps the views", async () => {
  await create("Kitchen");
  plugin.close();
  const program = Bun.spawn([process.execPath, Bun.fileURLToPath(import.meta.resolve("@f1/history/plugin-server"))], { env: { F1_ADDRESS: hub.url, F1_NAME: "history", F1_SECRET: "made-up" }, stdout: "ignore", stderr: "inherit" });
  try {
    while ((await problemOf(create("Ready"))) !== "nothing") await Bun.sleep(10);
    expect(await treeNow()).toContain("history/view-1 history/view-2");
  } finally {
    program.kill();
    await program.exited;
  }
});

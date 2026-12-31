import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineType, systemObjectsFrom, type Client, type ObjectSummary } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { settle } from "./helpers.ts";

// What is only there for F1 or a plugin to work is a system object, which lists leave out until somebody asks for it.

let hub: TestHub;
let plugin: Client;
let page: Client;
const refused: string[] = [];

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("garden");
  page = await hub.connect("page");
  refused.length = 0;
  for (const client of [plugin, page]) client.onError(({ message }) => refused.push(message));
});

afterEach(async () => {
  await hub.stop();
});

test("the objects of F1, links, and those of a type that says so are system objects, and the others are not", async () => {
  plugin.announce("lamp", { type: [defineType({ name: "garden.lamp@1" })] });
  plugin.announce("maker", { type: [defineType({ name: "garden.maker@1", isSystem: true })] });
  await settle(plugin);
  const isSystem = systemObjectsFrom(page);
  const all = page.subscribe({ online: true });
  await all.ready;
  await settle(page);
  const isSystemObject = (id: string) => isSystem(all.data[id] as ObjectSummary);
  expect(["garden/lamp", "garden/maker", "client/garden", "type/garden.lamp@1"].map(isSystemObject)).toEqual([false, true, true, true]);
  expect(isSystem({ owner: "garden", type: ["link@1"] })).toBe(true);
});

test("a shared type can begin or stop to be one for system objects without a new version", async () => {
  const saved = () => page.get("type/tool@1:definition.isSystem" as `${string}:definition`).catch(() => undefined) as Promise<unknown>;
  plugin.announce("tool", { type: [defineType({ name: "tool@1" })] });
  await settle(plugin);
  expect(await saved()).toBeUndefined();
  page.announce("tool", { type: [defineType({ name: "tool@1", isSystem: true })] });
  await settle(page);
  expect(await saved()).toBe(true);
  expect(refused).toEqual([]);
});

test("what is not true or false is refused", async () => {
  page.announce("tool", { type: [defineType({ name: "tool@1", isSystem: "yes" as never })] });
  await settle(page);
  expect(refused.join()).toContain('"isSystem" must be true or false');
});

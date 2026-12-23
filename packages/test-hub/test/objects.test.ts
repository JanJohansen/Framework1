import { afterEach, beforeEach, expect, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError } from "./expect-error.ts";

let hub: TestHub;

beforeEach(async () => {
  hub = await startTestHub();
});

afterEach(async () => {
  await hub.stop();
});

test("a client gets an object that another client has announced", async () => {
  const plugin = await hub.connect("hue");
  const browser = await hub.connect("browser-1");

  plugin.announce("lamp-3", {
    type: ["device@1", "lamp@1"],
    name: "Reading lamp",
    description: "Beside the armchair",
    tags: { room: ["living room"] },
    outputs: { on: { value: true } },
  });
  await plugin.get("hue/lamp-3");

  expect(await browser.get("hue/lamp-3")).toEqual({
    id: "hue/lamp-3",
    type: ["device@1", "lamp@1"],
    name: "Reading lamp",
    description: "Beside the armchair",
    tags: { room: ["living room"] },
    owner: "hue",
    online: true,
    outputs: {
      on: { value: true, ts: expect.any(Number) },
      error: { value: [], ts: expect.any(Number) },
    },
  });
});

test("get reads one part of an object", async () => {
  const plugin = await hub.connect("hue");
  plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: true } } });

  expect(await plugin.get("hue/lamp-3:outputs.on")).toEqual({ value: true, ts: expect.any(Number) });
  expect(await plugin.get("hue/lamp-3:outputs.on.value")).toBe(true);
  expect(await plugin.get("hue/lamp-3:type")).toEqual(["lamp@1"]);
});

test("get of something that does not exist gives not-found", async () => {
  const plugin = await hub.connect("hue");
  plugin.announce("lamp-3", { type: ["lamp@1"] });

  await expectError(plugin.get("hue/lamp-4"), "not-found");
  await expectError(plugin.get("hue/lamp-3:outputs.on"), "not-found");
  await expectError(plugin.get("hue/lamp-3:toString"), "not-found");
});

test("something that is not an address gives invalid", async () => {
  const browser = await hub.connect("browser-1");

  await expectError(browser.get("lamp-3"), "invalid");
  await expectError(browser.get("hue/"), "invalid");
  await expectError(browser.get("hue/lamp-3:"), "invalid");
  await expectError(browser.get("hue/lamp-3:outputs..on"), "invalid");
});

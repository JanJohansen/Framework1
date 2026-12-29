import { afterEach, beforeEach, expect, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import type { Announcement, Client, F1Error, ObjectPatch } from "@f1/sdk";
import { expectError, settle } from "./helpers.ts";

let hub: TestHub;
let plugin: Client;
let browser: Client;

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("hue");
  browser = await hub.connect("browser-1");
});

afterEach(async () => {
  await hub.stop();
});

test("only the owner can change or remove an object", async () => {
  plugin.announce("lamp-3", { type: ["lamp@1"], name: "Reading lamp", outputs: { on: { value: true } } });
  await settle(plugin);

  await expectError(browser.patch("hue/lamp-3", { outputs: { on: { value: false } } }), "not-allowed");
  await expectError(browser.patch("hue/lamp-3", { name: "Mine" }), "not-allowed");
  await expectError(browser.patch("hue/lamp-3", null), "not-allowed");
  expect(await browser.get("hue/lamp-3")).toMatchObject({ name: "Reading lamp", outputs: { on: { value: true } } });

  await plugin.patch("hue/lamp-3", { outputs: { on: { value: false } } });
  expect(await browser.get("hue/lamp-3:outputs.on.value")).toBe(false);
});

test("nobody can change what only F1 decides", async () => {
  plugin.announce("lamp-3", { type: ["lamp@1"] });
  await expectError(plugin.patch("hue/lamp-3", { online: false } as ObjectPatch), "not-allowed");
  await expectError(plugin.patch("hue/lamp-3", { owner: "browser-1" } as ObjectPatch), "not-allowed");
});

test("a patch of an unknown ID gives not-found and creates nothing", async () => {
  await expectError(plugin.patch("hue/lamp-4", { name: "Misspelled" }), "not-found");
  await expectError(browser.patch("hue/lamp-4", { name: "Misspelled" }), "not-found");
  await expectError(browser.get("hue/lamp-4"), "not-found");
});

test("an object with the wrong form is refused, and the owner is told why", async () => {
  const errors: { error: F1Error; address: string | undefined }[] = [];
  plugin.onError((error, { address }) => errors.push({ error, address }));

  const wrong = { name: "No type" } as unknown as Announcement;
  plugin.announce("lamp-1", wrong);
  plugin.announce("lamp-2", { type: [] });
  plugin.announce("lamp-3", { type: ["lamp@1"], tags: { room: "kitchen" as unknown as string[] } });
  plugin.announce("lamp-4", { type: ["lamp@1"], outputs: { on: true as never } });
  plugin.announce("lamp-5", { type: ["lamp@1"], outputs: { on: { value: true, ts: "today" as unknown as number } } });
  plugin.announce("lamp-6", { type: ["lamp@1"], outputs: { error: { value: "It fell" as unknown as string[] } } });
  await settle(plugin);

  expect(errors.map(({ error }) => error.code)).toEqual(Array(6).fill("invalid"));
  expect(errors.map(({ address }) => address)).toEqual([1, 2, 3, 4, 5, 6].map((number) => `hue/lamp-${number}`));
  expect(errors[0]!.error.message).toContain("type");
  await expectError(plugin.get("hue/lamp-1"), "not-found");
});

test("the output error can be filled and emptied, but not removed", async () => {
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"] });
  lamp.patch({ outputs: { error: { value: ["No answer from the bridge"] } } });
  expect(await plugin.get("hue/lamp-3:outputs.error.value")).toEqual(["No answer from the bridge"]);

  await expectError(plugin.patch("hue/lamp-3", { outputs: { error: null } }), "invalid");
  await expectError(plugin.patch("hue/lamp-3", { outputs: { error: { value: null } } }), "invalid");

  lamp.patch({ outputs: { error: { value: [] } } });
  expect(await plugin.get("hue/lamp-3:outputs.error.value")).toEqual([]);
});

test("an announcement replaces everything the owner said before", async () => {
  plugin.announce("lamp-3", { type: ["lamp@1"], name: "Old", outputs: { on: { value: true }, power: { value: 5 } } });
  await settle(plugin);
  const subscription = browser.subscribe("hue/lamp-3");
  await subscription.ready;

  plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: false } } });
  await settle(plugin, browser);
  expect(subscription.data).toEqual({
    id: "hue/lamp-3",
    type: ["lamp@1"],
    owner: "hue",
    online: true,
    outputs: { on: { value: false, ts: expect.any(Number) }, error: { value: [], ts: expect.any(Number) } },
  });
});

import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { F1Error, type Client } from "@f1/sdk";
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

test("a subscriber gets the object and then follows its changes", async () => {
  const lamp = plugin.announce("lamp-3", {
    type: ["lamp@1"],
    name: "Reading lamp",
    outputs: { on: { value: false }, brightness: { value: 50 } },
  });
  await settle(plugin);

  const subscription = browser.subscribe("hue/lamp-3");
  await subscription.ready;
  expect(subscription.data).toMatchObject({ id: "hue/lamp-3", owner: "hue", online: true, name: "Reading lamp" });
  expect(subscription.data?.outputs.on?.value).toBe(false);

  lamp.patch({ outputs: { on: { value: true } } });
  await settle(plugin, browser);
  expect(subscription.data?.outputs.on?.value).toBe(true);
  expect(subscription.data?.outputs.brightness?.value).toBe(50);
});

test("a subscriber can follow an output, or only its value", async () => {
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: false }, brightness: { value: 50 } } });
  await settle(plugin);

  const output = browser.subscribe("hue/lamp-3:outputs.on");
  const value = browser.subscribe("hue/lamp-3:outputs.on.value");
  await Promise.all([output.ready, value.ready]);
  expect(output.data).toEqual({ value: false, ts: expect.any(Number) });
  expect(value.data).toBe(false);

  lamp.patch({ outputs: { on: { value: true } } });
  await settle(plugin, browser);
  expect(output.data).toEqual({ value: true, ts: expect.any(Number) });
  expect(value.data).toBe(true);
});

test("onChange tells about changes to the part that is subscribed to, and about nothing else", async () => {
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: false }, brightness: { value: 50 } } });
  await settle(plugin);
  const seen: unknown[] = [];
  const subscription = browser.subscribe("hue/lamp-3:outputs.on.value");
  subscription.onChange((data) => seen.push(data));
  await subscription.ready;
  // Shares an object with the first, so changes to brightness reach this client.
  browser.subscribe("hue/lamp-3:outputs.brightness");

  lamp.patch({ outputs: { brightness: { value: 60 } } });
  lamp.patch({ outputs: { on: { value: true } } });
  lamp.patch({ outputs: { on: { value: true } } });
  lamp.patch({ name: "Another name" });
  await settle(plugin, browser);

  expect(seen).toEqual([false, true]);
});

test("null removes a property, and an array is replaced as a whole", async () => {
  const lamp = plugin.announce("lamp-3", {
    type: ["lamp@1"],
    description: "Beside the armchair",
    tags: { room: ["living room", "hall"], floor: ["1"] },
    outputs: { on: { value: true }, brightness: { value: 50 } },
  });
  await settle(plugin);
  const subscription = browser.subscribe("hue/lamp-3");
  await subscription.ready;

  lamp.patch({ description: null, tags: { room: ["kitchen"], floor: null }, outputs: { brightness: null } });
  await settle(plugin, browser);

  expect(subscription.data).toEqual({
    id: "hue/lamp-3",
    type: ["lamp@1"],
    tags: { room: ["kitchen"] },
    owner: "hue",
    online: true,
    outputs: {
      on: { value: true, ts: expect.any(Number) },
      error: { value: [], ts: expect.any(Number) },
    },
  });
});

test("a subscriber is told when the object is removed, and gets it again if it returns", async () => {
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: true } } });
  await settle(plugin);
  const object = browser.subscribe("hue/lamp-3");
  const value = browser.subscribe("hue/lamp-3:outputs.on.value");
  const seen: unknown[] = [];
  value.onChange((data) => seen.push(data));
  await Promise.all([object.ready, value.ready]);

  lamp.remove();
  await settle(plugin, browser);
  expect(object.data).toBeUndefined();
  expect(value.data).toBeUndefined();

  plugin.announce("lamp-3", { type: ["lamp@2"], outputs: { on: { value: false } } });
  await settle(plugin, browser);
  expect(object.data?.type).toEqual(["lamp@2"]);
  expect(seen).toEqual([true, undefined, false]);
});

test("something that does not exist yet can be subscribed to", async () => {
  const object = browser.subscribe("hue/lamp-3");
  const value = browser.subscribe("hue/lamp-3:outputs.on.value");
  await Promise.all([object.ready, value.ready]);
  expect(object.data).toBeUndefined();
  expect(value.data).toBeUndefined();

  plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: true } } });
  await settle(plugin, browser);
  expect(object.data?.type).toEqual(["lamp@1"]);
  expect(value.data).toBe(true);
});

test("a cancelled subscription hears nothing more, while another to the same address goes on", async () => {
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: 1 } } });
  await settle(plugin);
  const first = browser.subscribe("hue/lamp-3:outputs.on.value");
  const second = browser.subscribe("hue/lamp-3:outputs.on.value");
  const seenByFirst: unknown[] = [];
  const seenBySecond: unknown[] = [];
  await Promise.all([first.ready, second.ready]);
  first.onChange((data) => seenByFirst.push(data));
  second.onChange((data) => seenBySecond.push(data));

  first.cancel();
  first.cancel();
  lamp.patch({ outputs: { on: { value: 2 } } });
  await settle(plugin, browser);
  expect(seenByFirst).toEqual([]);
  expect(seenBySecond).toEqual([2]);

  second.cancel();
  lamp.patch({ outputs: { on: { value: 3 } } });
  await settle(plugin, browser);
  expect(seenBySecond).toEqual([2]);

  const again = browser.subscribe("hue/lamp-3:outputs.on.value");
  await again.ready;
  expect(again.data).toBe(3);
});

test("a subscription that is refused is reported, also when nobody waits for it", async () => {
  const reported: unknown[] = [];
  browser.onError((error, source) => reported.push([error.code, source]));

  const subscription = browser.subscribe("IDX/type=lamp@1");
  await settle(browser);
  expect(reported).toEqual([["invalid", { about: "subscribe", address: "IDX/type=lamp@1" }]]);
  await expectError(subscription.ready, "invalid");
  expect(() => browser.subscribe("lamp-3")).toThrow(F1Error);
});

test("a listener that throws does not keep the change from the others", async () => {
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: 1 } } });
  await settle(plugin);
  const written = spyOn(console, "error").mockImplementation(() => {});
  const mistake = new Error("A mistake in the listener");
  const value = browser.subscribe("hue/lamp-3:outputs.on.value");
  const output = browser.subscribe("hue/lamp-3:outputs.on");
  await Promise.all([value.ready, output.ready]);
  const seen: unknown[] = [];
  value.onChange(() => {
    throw mistake;
  });
  value.onChange((data) => seen.push(data));
  output.onChange((data) => seen.push(data));

  lamp.patch({ outputs: { on: { value: 2 } } });
  await settle(plugin, browser);
  expect(seen).toEqual([2, { value: 2, ts: expect.any(Number) }]);
  expect(written).toHaveBeenCalledWith(mistake);
  written.mockRestore();
});

test("onChange is not called when a wider subscription brings the same data again", async () => {
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { color: { value: { r: 1, g: 2, b: 3 } } } });
  await settle(plugin);
  const color = browser.subscribe("hue/lamp-3:outputs.color.value");
  await color.ready;
  const seen: unknown[] = [];
  color.onChange((data) => seen.push(data));

  await browser.subscribe("hue/lamp-3").ready;
  lamp.patch({ name: "Another name" });
  await settle(plugin, browser);
  expect(seen).toEqual([]);

  lamp.patch({ outputs: { color: { value: { g: 9 } } } });
  await settle(plugin, browser);
  expect(seen).toEqual([{ r: 1, g: 9, b: 3 }]);
});

test("a subscription that a listener cancels does not hear the change being told about", async () => {
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: 1 } } });
  await settle(plugin);
  const first = browser.subscribe("hue/lamp-3:outputs.on.value");
  const second = browser.subscribe("hue/lamp-3:outputs.on.value");
  await Promise.all([first.ready, second.ready]);
  const seen: unknown[] = [];
  first.onChange(() => second.cancel());
  second.onChange((data) => seen.push(data));

  lamp.patch({ outputs: { on: { value: 2 } } });
  lamp.patch({ outputs: { on: { value: 3 } } });
  await settle(plugin, browser);
  expect(seen).toEqual([]);
  expect(first.data).toBe(3);
  expect(second.data).not.toBe(3);
});

test("a refused subscription is not reported when the author waits for it", async () => {
  const reported: unknown[] = [];
  browser.onError((error) => reported.push(error));
  await expectError(browser.subscribe("IDX/type=lamp@1").ready, "invalid");
  expect(reported).toEqual([]);
});

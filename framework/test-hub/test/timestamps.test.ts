import { afterEach, beforeEach, expect, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import type { Client, OutputState } from "@f1/sdk";

let hub: TestHub;
let plugin: Client;

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("garden");
});

afterEach(async () => {
  await hub.stop();
});

function temperature(): Promise<OutputState> {
  return plugin.get("garden/sensor:outputs.temperature") as Promise<OutputState>;
}

test("the server gives a value the timestamp of its arrival", async () => {
  const before = Date.now();
  const sensor = plugin.announce("sensor", { type: ["thermometer@1"], outputs: { temperature: { value: 20 } } });
  const announced = await temperature();
  expect(announced.ts).toBeWithin(before, Date.now() + 1);

  await Bun.sleep(5);
  sensor.patch({ outputs: { temperature: { value: 21 } } });
  const patched = await temperature();
  expect(patched.ts).toBeWithin(announced.ts! + 1, Date.now() + 1);
});

test("an output without a value has no timestamp", async () => {
  plugin.announce("sensor", { type: ["thermometer@1"], outputs: { temperature: {} } });
  expect(await temperature()).toEqual({});
});

test("the owner can give the timestamp itself", async () => {
  const sensor = plugin.announce("sensor", { type: ["thermometer@1"], outputs: { temperature: { value: 20, ts: 1000 } } });
  expect(await temperature()).toEqual({ value: 20, ts: 1000 });

  sensor.patch({ outputs: { temperature: { value: 21, ts: 2000 } } });
  expect(await temperature()).toEqual({ value: 21, ts: 2000 });
});

test("an older value does not replace a newer one", async () => {
  const sensor = plugin.announce("sensor", { type: ["thermometer@1"], outputs: { temperature: { value: 20, ts: 2000 } } });

  sensor.patch({ outputs: { temperature: { value: 15, ts: 1000 } } });
  expect(await temperature()).toEqual({ value: 20, ts: 2000 });

  plugin.announce("sensor", { type: ["thermometer@1"], outputs: { temperature: { value: 15, ts: 1000 } } });
  expect(await temperature()).toEqual({ value: 20, ts: 2000 });
});

test("a timestamp in the future is replaced by that of the server", async () => {
  const before = Date.now();
  plugin.announce("sensor", {
    type: ["thermometer@1"],
    outputs: { temperature: { value: 20, ts: before + 3_600_000 } },
  });
  expect((await temperature()).ts).toBeWithin(before, Date.now() + 1);
});

test("a value that is removed leaves the timestamp of its removal", async () => {
  const sensor = plugin.announce("sensor", { type: ["thermometer@1"], outputs: { temperature: { value: 20, ts: 1000 } } });

  sensor.patch({ outputs: { temperature: { value: null, ts: 2000 } } });
  expect(await temperature()).toEqual({ ts: 2000 });

  sensor.patch({ outputs: { temperature: { value: 15, ts: 1500 } } });
  expect(await temperature()).toEqual({ ts: 2000 });
});

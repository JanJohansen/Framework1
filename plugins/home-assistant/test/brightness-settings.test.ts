import { afterEach, expect, test } from "bun:test";
import type { LiveObject } from "@f1/sdk";
import { runPlugin, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

// Home Assistant has these settings of Matter lamps from 0 to 254, and 255 means that the lamp takes the brightness it had last.
let running: RunningPlugin;
afterEach(() => running.stop());

const id = "home-assistant/device/lamp";
const setting = "number.lamp_on_level";
const port = "number-lamp_on_level";
const isLast = `${port}-last`;
const attributes = { min: 0, max: 255, step: 1 };

async function start(state: string, platform = "matter") {
  running = await runPlugin({
    devices: [{ id: "lamp", name: "Lamp", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] }],
    registry: [{ entity_id: setting, original_name: "On level", name: null, area_id: null, device_id: "lamp", platform, entity_category: "config", translation_key: "on_level" }],
    entities: { [setting]: { state, attributes, changed: 1700000000 } },
  });
  const subscription = running.browser.subscribe(id);
  await subscription.ready;
  return () => subscription.data as LiveObject;
}

const set = (input: string, value: unknown) => running.browser.patch(id, { inputs: { [input]: { value } } });

test("a brightness that is set is in percent, and is not the last one", async () => {
  const lamp = await start("127");
  expect(lamp().definition?.outputs?.[port]).toMatchObject({ name: "Brightness when turned on", valueType: { type: "number@1", min: 0, max: 100, unit: "%" } });
  expect(lamp().definition?.inputs?.[port]?.valueType).toMatchObject({ min: 0, max: 100, unit: "%" });
  expect(lamp().definition?.inputs?.[isLast]).toMatchObject({ name: "Brightness when turned on is the one it had last", valueType: "boolean@1" });
  expect(lamp().outputs[port]?.value).toBe(50);
  expect(lamp().outputs[isLast]?.value).toBe(false);
});

test("without a brightness of its own, there is no percentage, and the lamp takes the one it had last", async () => {
  const lamp = await start("255");
  expect(lamp().outputs[port]?.value).toBeUndefined();
  expect(lamp().outputs[isLast]?.value).toBe(true);
  running.home.change(setting, { state: "254", attributes, changed: 1700000010 });
  await waitUntil(() => lamp().outputs[port]?.value === 100);
  expect(lamp().outputs[isLast]?.value).toBe(false);
});

test("nothing is said about it while Home Assistant does not know it", async () => {
  const lamp = await start("unknown");
  expect(lamp().outputs[port]?.value).toBeUndefined();
  expect(lamp().outputs[isLast]?.value).toBeUndefined();
});

test("a percentage is sent as Home Assistant has it, and a little is never nothing", async () => {
  await start("255");
  for (const [percent, value] of [[100, 254], [50, 127], [0.1, 1], [0, 0]] as const) {
    const count = running.home.calls.length;
    await set(port, percent);
    await waitUntil(() => running.home.calls.length === count + 1);
    expect(running.home.calls.at(-1)).toEqual({ service: "number.set_value", entityId: setting, data: { value } });
  }
});

test("the switch goes back to the last brightness, and gives full brightness when there was none", async () => {
  const lamp = await start("127");
  // It has a brightness of its own already, which must not be lost.
  await set(isLast, false);
  await set(isLast, true);
  await waitUntil(() => running.home.calls.length === 1);
  expect(running.home.calls.at(-1)?.data).toEqual({ value: 255 });
  running.home.change(setting, { state: "255", attributes, changed: 1700000010 });
  await waitUntil(() => lamp().outputs[isLast]?.value === true);
  await set(isLast, false);
  await waitUntil(() => running.home.calls.length === 2);
  expect(running.home.calls.at(-1)?.data).toEqual({ value: 254 });
});

test("the same setting from another integration stays as it is", async () => {
  const lamp = await start("127", "mqtt");
  expect(lamp().outputs[port]?.value).toBe(127);
  expect(lamp().outputs).not.toHaveProperty(isLast);
});

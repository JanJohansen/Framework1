import { afterEach, expect, test } from "bun:test";
import { runPlugin, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

let running: RunningPlugin;
afterEach(() => running.stop());

interface MadeUpEntity {
  state?: string;
  attributes?: Record<string, unknown>;
  category?: "config" | "diagnostic";
  original?: string;
  platform?: string;
  key?: string;
}

/** One device with the given entities. Gives the policy that is suggested for each of its outputs, and nothing for one without. */
async function suggestedFor(entities: Record<string, MadeUpEntity>) {
  running = await runPlugin({
    entities: Object.fromEntries(Object.entries(entities).map(([id, { state = "on", attributes = {} }]) => [id, { state, attributes, changed: 1700000000 }])),
    registry: Object.entries(entities).map(([id, { category, original, platform = "test", key }]) => ({
      entity_id: id,
      area_id: null,
      device_id: "thing",
      platform,
      translation_key: key ?? null,
      entity_category: category ?? null,
      original_name: original ?? null,
    })),
    devices: [{ id: "thing", name: "Thing", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] }],
  });
  const { outputs } = await running.browser.describe("home-assistant/device/thing");
  return Object.fromEntries(Object.entries(outputs).flatMap(([port, { recording }]) => (recording === undefined ? [] : [[port, recording]])));
}

const temperature = { state: "21.5", attributes: { device_class: "temperature", unit_of_measurement: "°C" } };

test("numbers, true and false, choices and events are recorded, each with the policy that fits it", async () => {
  expect(
    await suggestedFor({
      "sensor.inside": temperature,
      "binary_sensor.door": { attributes: { device_class: "door" } },
      "sensor.program": { state: "eco", attributes: { device_class: "enum", options: ["eco", "quick"] } },
      "event.button": { state: "2026-12-24T10:00:00.000+00:00", attributes: { event_types: ["single"], event_type: "single" } },
    }),
  ).toEqual({ "sensor-inside": "measurement", "binary_sensor-door": "on-off", "sensor-program": "on-off", "event-button": "log" });
});

test("a text and a moment are not recorded", async () => {
  expect(await suggestedFor({ "sensor.message": { state: "Hello" }, "sensor.finished": { state: "2026-12-24T10:00:00+00:00", attributes: { device_class: "timestamp" } } })).toEqual({});
});

test("a setting and what is for finding faults are not recorded, except a battery", async () => {
  expect(
    await suggestedFor({
      "number.level": { state: "3", category: "config" },
      "switch.child_lock": { category: "config" },
      "sensor.signal": { state: "-60", attributes: { device_class: "signal_strength", unit_of_measurement: "dBm" }, category: "diagnostic" },
      "sensor.battery": { state: "80", attributes: { device_class: "battery", unit_of_measurement: "%" }, category: "diagnostic" },
      "binary_sensor.battery": { state: "off", attributes: { device_class: "battery" }, category: "diagnostic" },
    }),
  ).toEqual({ "sensor-battery": "measurement", "binary_sensor-battery": "on-off" });
});

test("the lamp that a device is for is recorded, and so is each of several lamps", async () => {
  const lamp = { attributes: { supported_color_modes: ["color_temp"], brightness: 128, color_temp_kelvin: 3000 } };
  expect(await suggestedFor({ "light.lamp": lamp })).toEqual({ on: "on-off", brightness: "measurement", colorTemperature: "measurement" });
  await running.stop();
  expect(await suggestedFor({ "light.left": { ...lamp, original: "Left" }, "light.right": { ...lamp, original: "Right" } })).toMatchObject({
    "light-left-on": "on-off",
    "light-left-brightness": "measurement",
    "light-right-on": "on-off",
  });
});

test("whether a button is held down is recorded, although Home Assistant has it among what is for finding faults", async () => {
  const suggested = await suggestedFor({
    "event.button": { state: "unknown", attributes: { event_types: ["multi_press_1"] }, platform: "matter" },
    "sensor.position": { state: "0", platform: "matter", key: "switch_current_position", category: "diagnostic", original: "Current switch position" },
  });
  expect(suggested["sensor-position"]).toBe("on-off");
});

test("what a sensor has measured can be asked for afterwards", async () => {
  await suggestedFor({ "sensor.inside": temperature });
  const address = "home-assistant/device/thing:outputs.sensor-inside";
  const following = running.browser.subscribe(address);
  await following.ready;
  running.home.change("sensor.inside", { state: "22" });
  await waitUntil(() => (following.data as { value?: unknown } | undefined)?.value === 22);
  const { entries, recording } = await running.browser.get(address, { history: { entries: 10 } });
  expect(recording).toBe("measurement");
  expect(entries.map((entry) => ("value" in entry ? entry.value : undefined))).toEqual([21.5, 22]);
});

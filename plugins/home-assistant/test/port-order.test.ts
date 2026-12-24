import { afterEach, expect, test } from "bun:test";
import type { LiveObject } from "@f1/sdk";
import { runPlugin, type RunningPlugin } from "./running-plugin.ts";

let running: RunningPlugin;
afterEach(() => running.stop());

const changed = 1700000000;
const device = { id: "light-2", name: "Light 2", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] };
const onLight2 = (entity_id: string, entity_category: string | null = null) => ({ entity_id, area_id: null, device_id: "light-2", platform: "zha", entity_category });

const light = { state: "on", attributes: { supported_color_modes: ["color_temp"], brightness: 128, color_temp_kelvin: 2700 }, changed };
const lightPorts = ["light-light_2-on", "light-light_2-brightness", "light-light_2-colorTemperature"];

const readDevice = async () => (await running.browser.get("home-assistant/device/light-2")) as LiveObject;

test("the light of a device comes first, then its readings, its settings and its diagnostics, with its availability last", async () => {
  running = await runPlugin({
    devices: [device],
    // Home Assistant tells about them in no particular order.
    registry: [
      onLight2("button.light_2_identify", "diagnostic"),
      onLight2("number.light_2_on_level", "config"),
      onLight2("select.light_2_power_on_behavior", "config"),
      onLight2("sensor.light_2_power"),
      onLight2("light.light_2"),
    ],
    entities: {
      "button.light_2_identify": { state: "unknown", attributes: { device_class: "identify" }, changed },
      "number.light_2_on_level": { state: "255", changed },
      "select.light_2_power_on_behavior": { state: "on", attributes: { options: ["on", "off"] }, changed },
      "sensor.light_2_power": { state: "4", attributes: { device_class: "power", unit_of_measurement: "W" }, changed },
      "light.light_2": light,
    },
  });
  const { definition } = await readDevice();
  const settings = ["number-light_2_on_level", "select-light_2_power_on_behavior"];
  expect(Object.keys(definition?.inputs ?? {})).toEqual([...lightPorts, ...settings]);
  expect(Object.keys(definition?.outputs ?? {})).toEqual([
    ...lightPorts,
    "sensor-light_2_power",
    ...settings,
    "available",
  ]);
});

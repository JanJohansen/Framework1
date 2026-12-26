import { afterEach, expect, test } from "bun:test";
import { runPlugin, type RunningPlugin } from "./running-plugin.ts";

let running: RunningPlugin;
afterEach(() => running.stop());

const changed = 1700000000;
const outside = { id: "outside", name: "Outside sensor", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] };
const registeredOutside = { entity_id: "sensor.outside", area_id: null, device_id: "outside", platform: "mqtt", entity_category: null };

async function startWith(state: string, attributes: Record<string, unknown> = {}) {
  running = await runPlugin({
    entities: { "sensor.outside": { state, attributes: { friendly_name: "Outside", device_class: "temperature", unit_of_measurement: "°C", ...attributes }, changed } },
    registry: [registeredOutside],
    devices: [outside],
  });
}

test("the state of an entity is an output of its device, named after the entity", async () => {
  await startWith("21.5");
  const device = await running.read("device/outside");
  expect(device.type).toEqual(["sensor@1", "device@1"]);
  expect(device.outputs["sensor-outside"]).toEqual({ value: 21.5, ts: changed * 1000 });
  expect(device.definition?.outputs?.["sensor-outside"]).toEqual({
    portType: "state",
    valueType: { type: "number@1", unit: "°C" },
    name: "Temperature",
    description: "Temperature measured by the sensor",
    recording: true,
  });
});

test("an entity has no object of its own, only its device", async () => {
  await startWith("21.5");
  expect(Object.keys(await running.browser.get({ owner: "home-assistant" })).sort()).toEqual(["home-assistant/connection", "home-assistant/device/outside"]);
});

test("a value that does not fit is an error of the device, with the name of its port", async () => {
  await startWith("broken", { unit_of_measurement: "W" });
  const device = await running.follow("device/outside");
  await device.until((object) => object?.outputs.error?.value !== undefined && (object.outputs.error.value as string[]).length > 0);
  expect(device.data?.outputs["sensor-outside"]?.value).toBeUndefined();
  expect(device.data?.outputs.error?.value).toEqual(['Temperature: Home Assistant sent "broken", which is not a number']);
});

test("unavailable keeps the last value, and the device says once that there is no contact", async () => {
  await startWith("21.5");
  const device = await running.follow("device/outside");
  running.home.change("sensor.outside", { state: "unavailable", changed: changed + 10 });
  await device.until((object) => (object?.outputs.error?.value as string[] | undefined)?.length === 1);
  expect(device.data?.outputs["sensor-outside"]?.value).toBe(21.5);
  expect(device.data?.outputs.error?.value).toEqual(["Home Assistant has no contact with it"]);
});

test("attributes are not ports, so nothing in them reaches the Explorer, not even a secret", async () => {
  await startWith("21.5", { battery: 80, access_token: "secret-token" });
  const device = await running.read("device/outside");
  expect(Object.keys(device.outputs).filter((name) => name.includes("attributes"))).toEqual([]);
  expect(Object.keys(device.definition?.outputs ?? {}).filter((name) => name.includes("attributes"))).toEqual([]);
  expect(JSON.stringify(device)).not.toContain("secret-token");
});

test("the description of a port says what it measures, without its domain, device class or category", async () => {
  running = await runPlugin({
    entities: { "sensor.outside": { state: "21.5", attributes: { friendly_name: "Outside", device_class: "temperature", unit_of_measurement: "°C" }, changed } },
    registry: [{ ...registeredOutside, entity_category: "diagnostic" }],
    devices: [outside],
  });
  const device = await running.read("device/outside");
  expect(device.definition?.outputs?.["sensor-outside"]?.description).toBe("Temperature measured by the sensor");
});

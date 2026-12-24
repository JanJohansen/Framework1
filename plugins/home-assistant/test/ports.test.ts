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
  expect(device.type).toEqual(["home-assistant.device@1"]);
  expect(device.outputs["sensor-outside"]).toEqual({ value: 21.5, ts: changed * 1000 });
  expect(device.definition?.outputs?.["sensor-outside"]).toEqual({
    portType: "state",
    valueType: { type: "number@1", unit: "°C" },
    description: "Outside, domain sensor, device class temperature",
  });
});

test("an entity has no object of its own, only its device", async () => {
  await startWith("21.5");
  expect(Object.keys(await running.browser.get({ owner: "home-assistant" }))).toEqual(["home-assistant/device/outside"]);
});

test("a value that does not fit is an error of the device, named by its port", async () => {
  await startWith("broken", { unit_of_measurement: "W" });
  const device = await running.follow("device/outside");
  await device.until((object) => object?.outputs.error?.value !== undefined && (object.outputs.error.value as string[]).length > 0);
  expect(device.data?.outputs["sensor-outside"]?.value).toBeUndefined();
  expect(device.data?.outputs.error?.value).toEqual(['sensor-outside: Home Assistant sent "broken", which is not a number']);
});

test("unavailable keeps the last value, and the error of the device names the port", async () => {
  await startWith("21.5");
  const device = await running.follow("device/outside");
  running.home.change("sensor.outside", { state: "unavailable", changed: changed + 10 });
  await device.until((object) => (object?.outputs.error?.value as string[] | undefined)?.length === 1);
  expect(device.data?.outputs["sensor-outside"]?.value).toBe(21.5);
  expect(device.data?.outputs.error?.value).toEqual(["sensor-outside: Home Assistant has no contact with it"]);
});

test("the attributes of an entity are an on-demand output of its device, named after the entity", async () => {
  await startWith("21.5", { battery: 80 });
  const device = await running.read("device/outside");
  expect(device.outputs["sensor-outside-attributes"]).toEqual({ onDemand: true });
  expect(device.definition?.outputs?.["sensor-outside-attributes"]).toMatchObject({ portType: "state", valueType: "json@1" });
  const subscription = running.browser.subscribe("home-assistant/device/outside:outputs.sensor-outside-attributes.value");
  await subscription.ready;
  expect(subscription.data).toMatchObject({ battery: 80, unit_of_measurement: "°C" });
});

test("the description of a port tells the domain, device class and category", async () => {
  running = await runPlugin({
    entities: { "sensor.outside": { state: "21.5", attributes: { friendly_name: "Outside", device_class: "temperature", unit_of_measurement: "°C" }, changed } },
    registry: [{ ...registeredOutside, entity_category: "diagnostic" }],
    devices: [outside],
  });
  const device = await running.read("device/outside");
  expect(device.definition?.outputs?.["sensor-outside"]?.description).toBe("Outside, domain sensor, device class temperature, category diagnostic");
});

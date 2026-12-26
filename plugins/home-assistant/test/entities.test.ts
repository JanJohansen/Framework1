import { afterEach, expect, test } from "bun:test";
import { portName } from "../src/plugin-server/entity-ports.ts";
import type { FakeEntity } from "./fake-home-assistant.ts";
import { runPlugin, withDeviceForEachEntity, type RunningPlugin } from "./running-plugin.ts";

let running: RunningPlugin;
afterEach(() => running.stop());

const changed = 1700000000;

async function start(entities: Record<string, FakeEntity>, registry?: Record<string, unknown>[]) {
  running = await runPlugin(withDeviceForEachEntity({ entities, registry }));
}

const moment = "2026-12-23T10:00:00.123456+01:00";
const momentAsNumber = Date.UTC(2026, 11, 23, 9, 0, 0, 123);

/** Each row of the table in the design: the entity, its state and attributes, its value type, and its value. */
const rows: [string, string, Record<string, unknown>, unknown, unknown][] = [
  ["binary_sensor.door", "on", { device_class: "door" }, "boolean@1", true],
  ["binary_sensor.window", "off", {}, "boolean@1", false],
  ["schedule.night", "on", {}, "boolean@1", true],
  ["calendar.family", "off", {}, "boolean@1", false],
  ["group.downstairs", "on", {}, "boolean@1", true],
  ["group.family", "not_home", {}, "string@1", "not_home"],
  ["update.firmware", "on", { installed_version: "1" }, "boolean@1", true],
  ["number.volume", "30", { unit_of_measurement: "%" }, { type: "number@1", unit: "%" }, 30],
  ["input_number.limit", "-2.5", {}, "number@1", -2.5],
  ["counter.visits", "7", {}, "number@1", 7],
  ["sensor.outside", "21.5", { unit_of_measurement: "°C", device_class: "temperature" }, { type: "number@1", unit: "°C" }, 21.5],
  ["sensor.index", "3", { device_class: "aqi" }, "number@1", 3],
  ["sensor.count", "12", { state_class: "total" }, "number@1", 12],
  ["select.mode", "eco", { options: ["eco", "fast"] }, { type: "enum@1", choices: [{ value: "eco", name: "Eco" }, { value: "fast", name: "Fast" }] }, "eco"],
  ["input_select.scene", "a", { options: ["a"] }, { type: "enum@1", choices: [{ value: "a", name: "A" }] }, "a"],
  ["sensor.washer", "idle", { device_class: "enum", options: ["idle", "busy"] }, { type: "enum@1", choices: [{ value: "idle", name: "Idle" }, { value: "busy", name: "Busy" }] }, "idle"],
  ["sensor.no_choices", "idle", { device_class: "enum" }, "string@1", "idle"],
  ["input_button.bell", moment, {}, "date-time@1", momentAsNumber],
  ["scene.evening", moment, {}, "date-time@1", momentAsNumber],
  ["datetime.alarm", moment, {}, "date-time@1", momentAsNumber],
  ["sensor.next_alarm", moment, { device_class: "timestamp" }, "date-time@1", momentAsNumber],
  ["sensor.started", moment, { device_class: "uptime" }, "date-time@1", momentAsNumber],
  ["image.map", moment, {}, "date-time@1", momentAsNumber],
  ["notify.phone", moment, {}, "date-time@1", momentAsNumber],
  ["tts.voice", moment, {}, "date-time@1", momentAsNumber],
  ["stt.voice", moment, {}, "date-time@1", momentAsNumber],
  ["conversation.home", moment, {}, "date-time@1", momentAsNumber],
  ["ai_task.home", moment, {}, "date-time@1", momentAsNumber],
  ["date.holiday", "2026-12-24", {}, "date@1", "2026-12-24"],
  ["sensor.garbage", "2026-12-24", { device_class: "date" }, "date@1", "2026-12-24"],
  ["time.wake", "07:30:00", {}, "time@1", "07:30:00"],
  ["sensor.message", "21.5", {}, "string@1", "21.5"],
  ["weather.home", "sunny", {}, "string@1", "sunny"],
  ["media_player.kitchen", "off", {}, "string@1", "off"],
];

/** Numbers, true and false, and choices. `recorded.test.ts` has the rules. */
const isRecorded = (valueType: unknown) => /number@1|boolean@1|enum@1/.test(JSON.stringify(valueType));

test("the state of an entity is a port of its device, with the value type that fits it", async () => {
  await start(Object.fromEntries(rows.map(([entityId, state, attributes]) => [entityId, { state, attributes, changed }])));
  for (const [entityId, , , valueType, value] of rows) {
    const { definition, outputs } = await running.readPorts(entityId);
    const name = portName(entityId);
    expect({ entityId, definition: definition?.outputs?.[name], state: outputs[name], error: outputs.error?.value }).toEqual({
      entityId,
      definition: { portType: "state", valueType: valueType as string, name: expect.any(String), description: expect.any(String), ...(isRecorded(valueType) && { recording: true }) },
      state: { value, ts: changed * 1000 },
      error: [],
    });
  }
});

test("what can be turned on and off has the output `on` and no other state", async () => {
  const domains = ["switch", "input_boolean", "fan", "automation", "script", "siren", "humidifier", "remote"];
  await start(Object.fromEntries(domains.map((domain, index) => [`${domain}.one`, { state: index % 2 ? "off" : "on", changed }])));
  for (const [index, domain] of domains.entries()) {
    const entityId = `${domain}.one`;
    const { outputs } = await running.readPorts(entityId);
    const described = await running.describePorts(entityId);
    // An outlet is what its device is for, so its port has the name of the shared type.
    const on = domain === "switch" ? "on" : portName(entityId, "on");
    expect(outputs[on]).toEqual({ value: index % 2 === 0, ts: changed * 1000 });
    expect(outputs[portName(entityId)]).toBeUndefined();
    expect(described.outputs[on]).toMatchObject({ portType: "state", valueType: "boolean@1" });
    // Of these, only a switch can be set so far.
    expect(Object.keys(described.inputs)).toEqual(domain === "switch" ? ["on"] : []);
  }
});

test("a value that does not fit gives no value, and the error of the device has the name of the port", async () => {
  const unfit: [string, string, Record<string, unknown>, string][] = [
    ["sensor.number", "broken", { unit_of_measurement: "W" }, "a number"],
    ["sensor.empty", "", { unit_of_measurement: "W" }, "a number"],
    ["sensor.endless", "Infinity", { unit_of_measurement: "W" }, "a number"],
    ["binary_sensor.door", "ajar", {}, "on or off"],
    ["select.mode", "slow", { options: ["eco", "fast"] }, "one of the choices"],
    ["input_button.bell", "yesterday", {}, "a date and time"],
    ["sensor.no_zone", "2026-12-23T10:00:00", { device_class: "timestamp" }, "a date and time"],
    ["date.holiday", "2026-02-30", {}, "a date"],
    ["time.wake", "25:00", {}, "a time"],
  ];
  const others = { "switch.pump": { state: "jammed", changed }, "light.lamp": { state: "2", changed } };
  await start({ ...Object.fromEntries(unfit.map(([entityId, state, attributes]) => [entityId, { state, attributes, changed }])), ...others });
  for (const [entityId, state, , expected] of unfit) {
    const { definition, outputs } = await running.readPorts(entityId);
    const port = portName(entityId);
    expect(outputs[port]?.value).toBeUndefined();
    expect(outputs.error?.value).toEqual([`${definition?.outputs?.[port]?.name}: Home Assistant sent "${state}", which is not ${expected}`]);
  }
  expect((await running.readPorts("switch.pump")).outputs.error?.value).toEqual([
    `On: Home Assistant sent "jammed", which is not on or off`,
  ]);
  expect((await running.readPorts("light.lamp")).outputs["on"]?.value).toBeUndefined();

  const sensor = await running.followPorts("sensor.number");
  running.home.change("sensor.number", { state: "900", changed: changed + 10 });
  await sensor.until((object) => object?.outputs[portName("sensor.number")]?.value === 900);
  expect(sensor.data?.outputs.error?.value).toEqual([]);
  running.home.change("sensor.number", { state: "too much", changed: changed + 20 });
  await sensor.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  expect(sensor.data?.outputs.error?.value).toEqual([`Sensor: Home Assistant sent "too much", which is not a number`]);
  expect(sensor.data?.outputs[portName("sensor.number")]?.value).toBe(900);
});

test("a value stays while Home Assistant does not say one, and there is none before the first", async () => {
  const attributes = { unit_of_measurement: "°C" };
  await start({ "sensor.outside": { state: "21.5", attributes, changed }, "sensor.new": { state: "unknown", attributes, changed } });
  const created = await running.readPorts("sensor.new");
  expect(created.outputs[portName("sensor.new")]?.value).toBeUndefined();
  expect(created.outputs.error?.value).toEqual([]);

  const sensor = await running.followPorts("sensor.outside");
  const name = portName("sensor.outside");
  running.home.change("sensor.outside", { state: "unavailable", removedAttributes: ["unit_of_measurement"], changed: changed + 10 });
  await sensor.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  expect(sensor.data?.outputs[name]).toEqual({ value: 21.5, ts: changed * 1000 });
  expect(sensor.data?.definition?.outputs?.[name]?.valueType).toEqual({ type: "number@1", unit: "°C" });
  running.home.change("sensor.outside", { state: "unknown", attributes, changed: changed + 20 });
  await sensor.until((object) => (object?.outputs.error?.value as string[]).length === 0);
  expect(sensor.data?.outputs[name]).toEqual({ value: 21.5, ts: changed * 1000 });
});

test("the port follows when its unit or its choices change", async () => {
  await start({
    "sensor.outside": { state: "20", attributes: { unit_of_measurement: "°C" }, changed },
    "select.mode": { state: "eco", attributes: { options: ["eco", "fast"] }, changed },
  });
  const name = portName("sensor.outside");
  const sensor = await running.followPorts("sensor.outside");
  running.home.change("sensor.outside", { state: "68", attributes: { unit_of_measurement: "°F" }, changed: changed + 10 });
  await sensor.until((object) => object?.outputs[name]?.value === 68);
  expect(sensor.data?.definition?.outputs?.[name]?.valueType).toEqual({ type: "number@1", unit: "°F" });
  running.home.change("sensor.outside", { state: "a lot", removedAttributes: ["unit_of_measurement"], changed: changed + 20 });
  await sensor.until((object) => object?.outputs[name]?.value === "a lot");
  expect(sensor.data?.definition?.outputs?.[name]?.valueType).toBe("string@1");

  const select = await running.followPorts("select.mode");
  running.home.change("select.mode", { attributes: { options: ["eco"] }, updated: changed + 10 });
  await select.until((object) => JSON.stringify(object?.definition).includes('[{"value":"eco","name":"Eco"}]'));
  expect(select.data?.outputs[portName("select.mode")]).toEqual({ value: "eco", ts: changed * 1000 });
});

test("the device has the room, and an entity that is not registered has no port", async () => {
  running = await runPlugin({
    entities: {
      "sensor.outside": { state: "20", attributes: { device_class: "temperature" }, changed },
      "sensor.unregistered": { state: "20", attributes: { friendly_name: "Made in a file", device_class: "humidity" }, changed },
    },
    registry: [{ entity_id: "sensor.outside", area_id: null, device_id: "outside-device", platform: "mqtt", entity_category: "diagnostic" }],
    devices: [{ id: "outside-device", name: "Outside", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] }],
  });
  const device = await running.read("device/outside-device");
  expect(device.tags).toEqual({});
  expect(device.description).toBe("Through MQTT");
  expect(device.definition?.outputs?.[portName("sensor.outside")]?.description).toBe("Temperature measured by the sensor");
  expect(Object.keys(device.outputs)).not.toContain(portName("sensor.unregistered"));
  expect(Object.keys(await running.browser.get({ owner: "home-assistant" })).sort()).toEqual(["home-assistant/connection", "home-assistant/device/outside-device"]);
});

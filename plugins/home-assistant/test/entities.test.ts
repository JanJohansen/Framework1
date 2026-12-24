import { afterEach, expect, test } from "bun:test";
import type { FakeEntity } from "./fake-home-assistant.ts";
import { runPlugin, withDeviceForEachEntity, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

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
  ["select.mode", "eco", { options: ["eco", "fast"] }, { type: "enum@1", choices: [{ value: "eco" }, { value: "fast" }] }, "eco"],
  ["input_select.scene", "a", { options: ["a"] }, { type: "enum@1", choices: [{ value: "a" }] }, "a"],
  ["sensor.washer", "idle", { device_class: "enum", options: ["idle", "busy"] }, { type: "enum@1", choices: [{ value: "idle" }, { value: "busy" }] }, "idle"],
  ["sensor.no_choices", "idle", { device_class: "enum" }, "string@1", "idle"],
  ["button.restart", moment, {}, "date-time@1", momentAsNumber],
  ["input_button.bell", moment, {}, "date-time@1", momentAsNumber],
  ["scene.evening", moment, {}, "date-time@1", momentAsNumber],
  ["event.doorbell", moment, { event_type: "pressed" }, "date-time@1", momentAsNumber],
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

test("the state of an entity has the value type that fits it", async () => {
  await start(Object.fromEntries(rows.map(([entityId, state, attributes]) => [entityId, { state, attributes, changed }])));
  for (const [entityId, , , valueType, value] of rows) {
    const { type, definition, outputs } = await running.read(entityId);
    expect({ entityId, type, definition, state: outputs.state, error: outputs.error?.value }).toEqual({
      entityId,
      type: ["home-assistant.entity@1"],
      definition: { outputs: { state: { portType: "state", valueType: valueType as string } } },
      state: { value, ts: changed * 1000 },
      error: [],
    });
  }
});

test("what can be turned on and off is switchable, and has no other state", async () => {
  const domains = ["switch", "input_boolean", "fan", "automation", "script", "siren", "humidifier", "remote"];
  await start(Object.fromEntries(domains.map((domain, index) => [`${domain}.one`, { state: index % 2 ? "off" : "on", changed }])));
  for (const [index, domain] of domains.entries()) {
    const { type, definition, outputs } = await running.read(`${domain}.one`);
    expect(type).toEqual(["switchable@1", "home-assistant.entity@1"]);
    expect(definition).toBeUndefined();
    expect(outputs).toEqual({ on: { value: index % 2 === 0, ts: changed * 1000 }, attributes: { onDemand: true }, error: expect.anything() });
  }
});

test("a value that does not fit gives no value, and the error says what was received", async () => {
  const unfit: [string, string, Record<string, unknown>, string][] = [
    ["sensor.number", "broken", { unit_of_measurement: "W" }, "a number"],
    ["sensor.empty", "", { unit_of_measurement: "W" }, "a number"],
    ["sensor.endless", "Infinity", { unit_of_measurement: "W" }, "a number"],
    ["binary_sensor.door", "ajar", {}, "on or off"],
    ["select.mode", "slow", { options: ["eco", "fast"] }, "one of the choices"],
    ["button.restart", "yesterday", {}, "a date and time"],
    ["sensor.no_zone", "2026-12-23T10:00:00", { device_class: "timestamp" }, "a date and time"],
    ["date.holiday", "2026-02-30", {}, "a date"],
    ["time.wake", "25:00", {}, "a time"],
  ];
  const others = { "switch.pump": { state: "jammed", changed }, "light.lamp": { state: "2", changed } };
  await start({ ...Object.fromEntries(unfit.map(([entityId, state, attributes]) => [entityId, { state, attributes, changed }])), ...others });
  for (const [entityId, state, , expected] of unfit) {
    const { outputs } = await running.read(entityId);
    expect(outputs.state?.value).toBeUndefined();
    expect(outputs.error?.value).toEqual([`state: Home Assistant sent "${state}", which is not ${expected}`]);
  }
  expect((await running.read("switch.pump")).outputs).toMatchObject({ error: { value: ['on: Home Assistant sent "jammed", which is not on or off'] } });
  expect((await running.read("light.lamp")).outputs.on?.value).toBeUndefined();

  const sensor = await running.follow("sensor.number");
  running.home.change("sensor.number", { state: "900", changed: changed + 10 });
  await sensor.until((object) => object?.outputs.state?.value === 900);
  expect(sensor.data?.outputs.error?.value).toEqual([]);
  running.home.change("sensor.number", { state: "too much", changed: changed + 20 });
  await sensor.until((object) => object?.outputs.state?.value === undefined);
  expect(sensor.data?.outputs.error?.value).toEqual(['state: Home Assistant sent "too much", which is not a number']);
});

test("unknown removes the value, and unavailable keeps it", async () => {
  const attributes = { unit_of_measurement: "°C" };
  await start({ "sensor.outside": { state: "21.5", attributes, changed }, "sensor.new": { state: "unknown", attributes, changed } });
  expect((await running.read("sensor.new")).outputs).toEqual({ attributes: { onDemand: true }, error: { value: [], ts: expect.any(Number) } });

  const sensor = await running.follow("sensor.outside");
  running.home.change("sensor.outside", { state: "unavailable", removedAttributes: ["unit_of_measurement"], changed: changed + 10 });
  await sensor.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  expect(sensor.data?.outputs.state).toEqual({ value: 21.5, ts: changed * 1000 });
  expect(sensor.data?.definition?.outputs?.state?.valueType).toEqual({ type: "number@1", unit: "°C" });
  running.home.change("sensor.outside", { state: "unknown", attributes, changed: changed + 20 });
  await sensor.until((object) => object?.outputs.state?.value === undefined);
  expect(sensor.data?.outputs.error?.value).toEqual([]);
});

test("the object follows when its unit or its choices change", async () => {
  await start({
    "sensor.outside": { state: "20", attributes: { unit_of_measurement: "°C" }, changed },
    "select.mode": { state: "eco", attributes: { options: ["eco", "fast"] }, changed },
  });
  const sensor = await running.follow("sensor.outside");
  running.home.change("sensor.outside", { state: "68", attributes: { unit_of_measurement: "°F" }, changed: changed + 10 });
  await sensor.until((object) => object?.outputs.state?.value === 68);
  expect(sensor.data?.definition?.outputs?.state?.valueType).toEqual({ type: "number@1", unit: "°F" });
  running.home.change("sensor.outside", { state: "a lot", removedAttributes: ["unit_of_measurement"], changed: changed + 20 });
  await sensor.until((object) => object?.outputs.state?.value === "a lot");
  expect(sensor.data?.definition?.outputs?.state?.valueType).toBe("string@1");

  const select = await running.follow("select.mode");
  running.home.change("select.mode", { attributes: { options: ["eco"] }, updated: changed + 10 });
  await select.until((object) => JSON.stringify(object?.definition).includes('[{"value":"eco"}]'));
  expect(select.data?.outputs.state).toEqual({ value: "eco", ts: changed * 1000 });
});

test("all tags of the design are set, and an entity that is not registered has no object", async () => {
  // Not through `start`, which gives every entity a device, since this test needs one entity without.
  running = await runPlugin({
    entities: {
      "sensor.outside": { state: "20", attributes: { device_class: "temperature" }, changed },
      "sensor.unregistered": { state: "20", attributes: { friendly_name: "Made in a file", device_class: "humidity" }, changed },
    },
    registry: [{ entity_id: "sensor.outside", area_id: null, device_id: "outside-device", platform: "mqtt", entity_category: "diagnostic" }],
    devices: [{ id: "outside-device", name: null, name_by_user: null, area_id: null, disabled_by: null, identifiers: [] }],
  });
  expect((await running.read("sensor.outside")).tags).toEqual({
    integration: ["mqtt"],
    domain: ["sensor"],
    category: ["diagnostic"],
    "device-class": ["temperature"],
    "device-id": ["home-assistant/device/outside-device"],
  });
  expect(Object.keys(await running.browser.get({ tags: { "device-class": "temperature" } }))).toEqual(["home-assistant/sensor.outside"]);
  expect(Object.keys(await running.browser.get({ tags: { "device-class": "humidity" } }))).toEqual([]);
});

test("the attributes are there for whoever asks for them, and only then", async () => {
  const attributes = { friendly_name: "Sun", elevation: 12, next: { dawn: "07:00", dusk: "16:00" }, sides: ["east"], empty: null };
  await start({ "sun.sun": { state: "above_horizon", attributes, changed } });
  const { outputs } = await running.read("sun.sun");
  expect(outputs.attributes).toEqual({ onDemand: true });
  expect((await running.browser.get("type/home-assistant.entity@1")).definition?.outputs?.attributes).toMatchObject({ portType: "state", valueType: "json@1" });

  const subscription = running.browser.subscribe("home-assistant/sun.sun:outputs.attributes.value");
  await subscription.ready;
  // Nothing can have the value null in F1, so an attribute without a value is left out.
  expect(subscription.data).toEqual({ friendly_name: "Sun", elevation: 12, next: { dawn: "07:00", dusk: "16:00" }, sides: ["east"] });

  running.home.change("sun.sun", { attributes: { elevation: 13, next: { dusk: "16:01" } }, removedAttributes: ["sides"], updated: changed + 10 });
  await waitUntil(() => (subscription.data as typeof attributes).elevation === 13);
  expect(subscription.data).toEqual({ friendly_name: "Sun", elevation: 13, next: { dusk: "16:01" } });
});

test("the attributes stay right when the object has to be described anew", async () => {
  await start({ "sensor.outside": { state: "20", attributes: { unit_of_measurement: "°C", battery: 5 }, changed } });
  const subscription = running.browser.subscribe("home-assistant/sensor.outside:outputs.attributes.value");
  await subscription.ready;
  running.home.change("sensor.outside", { attributes: { state_class: "measurement" }, removedAttributes: ["unit_of_measurement", "battery"], updated: changed + 10 });
  await waitUntil(() => "state_class" in (subscription.data as object));
  expect(subscription.data).toEqual({ state_class: "measurement" });
});

test("nobody can read a secret in the attributes", async () => {
  const secret = "made-up-5f2a9c";
  await start({
    "camera.door": {
      state: "idle",
      attributes: { access_token: secret, entity_picture: `/api/camera_proxy/camera.door?token=${secret}`, brand: "Acme" },
      changed,
    },
    "image.map": {
      state: moment,
      attributes: { access_token: secret, entity_picture: `/api/image_proxy/image.map?token=${secret}`, friendly_name: "Map" },
      changed,
    },
    "sensor.other": {
      state: "ok",
      attributes: {
        api_key: secret,
        apiKey: secret,
        Password: secret,
        client_secret: secret,
        picture: `https://example.com/a.jpg?size=2&authSig=${secret}`,
        stream: `rtsp://admin:${secret}@10.0.0.7/live`,
        nested: { deep: [{ token: secret, label: "kept" }, `http://example.com/?access_token=${secret}`, "kept too"] },
        website: "https://example.com/page?size=2",
      },
      changed,
    },
  });
  const attributesOf = async (entityId: string) => {
    const subscription = running.browser.subscribe(`home-assistant/${entityId}:outputs.attributes.value` as string);
    await subscription.ready;
    return subscription.data;
  };
  expect(await attributesOf("camera.door")).toEqual({ brand: "Acme" });
  expect(await attributesOf("image.map")).toEqual({ friendly_name: "Map" });
  expect(await attributesOf("sensor.other")).toEqual({ nested: { deep: [{ label: "kept" }, "kept too"] }, website: "https://example.com/page?size=2" });

  // Also not after a change, when Home Assistant has made a new token.
  running.home.change("camera.door", { attributes: { access_token: `${secret}-2`, entity_picture: `/api/x?token=${secret}-2`, motion: true }, updated: changed + 10 });
  const camera = running.browser.subscribe("home-assistant/camera.door:outputs.attributes.value");
  await camera.ready;
  await waitUntil(() => "motion" in (camera.data as object));
  expect(camera.data).toEqual({ brand: "Acme", motion: true });
});

import { afterEach, expect, test } from "bun:test";
import { runPlugin, type RunningPlugin } from "./running-plugin.ts";

let running: RunningPlugin;
afterEach(() => running.stop());

const device = { id: "thing", name: "Thing", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] };

interface MadeUpEntity {
  state?: string;
  attributes?: Record<string, unknown>;
  platform?: string;
  key?: string;
  category?: "config" | "diagnostic";
  original?: string;
  name?: string;
}

/** One device with the given entities. Gives its definition, in which a port is found by the entity ID with a dash. */
async function definitionWith(entities: Record<string, MadeUpEntity>) {
  running = await runPlugin({
    entities: Object.fromEntries(Object.entries(entities).map(([id, { state = "on", attributes = {} }]) => [id, { state, attributes, changed: 1700000000 }])),
    registry: Object.entries(entities).map(([id, { platform = "test", key, category, original, name }]) => ({
      entity_id: id,
      area_id: null,
      device_id: "thing",
      platform,
      entity_category: category ?? null,
      translation_key: key ?? null,
      original_name: original ?? null,
      name: name ?? null,
    })),
    devices: [device],
  });
  return (await running.read("device/thing")).definition!;
}

const level = { state: "254", attributes: { min: 0, max: 255, step: 1 }, platform: "matter", category: "config" } as const;

test("the two brightness settings of a lamp have the names of Home Assistant, and say what they do", async () => {
  const { inputs, outputs } = await definitionWith({
    "number.lamp_on_level": { ...level, key: "on_level", original: "On level" },
    "number.lamp_power_on_level": { ...level, key: "power_on_level", original: "Power-on level" },
  });
  expect(inputs?.["number-lamp_on_level"]?.name).toBe("On level");
  expect(inputs?.["number-lamp_on_level"]?.description).toStartWith("Brightness when turned on. The brightness that the lamp takes each time it is turned on");
  expect(outputs?.["number-lamp_power_on_level"]?.name).toBe("Power-on level");
  expect(outputs?.["number-lamp_power_on_level"]?.description).toStartWith("Brightness when power returns. The brightness that the lamp takes when it gets power again");
  // The port that F1 has made for it.
  expect(outputs?.["number-lamp_power_on_level-last"]).toMatchObject({ name: "Power-on level resume last", description: expect.stringMatching(/^Brightness when power returns is the one it had last\. Whether/) });
});

test("a setting is also known by its name, when the integration has no key for it", async () => {
  const { inputs } = await definitionWith({
    "select.plug_power_on_behavior": { state: "previous", attributes: { options: ["off", "previous", "on"] }, platform: "mqtt", category: "config", original: "Power-on behavior" },
  });
  expect(inputs?.["select-plug_power_on_behavior"]).toMatchObject({ name: "Power-on behavior", description: expect.stringMatching(/^On or off when power returns\. .*gets power again/) });
});

test("the name that the user has given counts before the one in the list, and the text stays", async () => {
  const { inputs } = await definitionWith({ "number.lamp_on_level": { ...level, key: "on_level", original: "On level", name: "Evening light" } });
  expect(inputs?.["number-lamp_on_level"]).toMatchObject({ name: "Evening light", description: expect.stringContaining("each time it is turned on") });
});

test("a switch that is a setting says what it does, and not that it turns a switch on or off", async () => {
  const { inputs, outputs } = await definitionWith({
    "switch.robot_child_lock": { platform: "roborock", key: "child_lock", category: "config", original: "Child lock" },
    "switch.robot_odd": { platform: "roborock", key: "odd", category: "config", original: "Odd" },
  });
  expect(inputs?.["switch-robot_child_lock-on"]).toMatchObject({ name: "Child lock", description: expect.stringContaining("buttons on the vacuum") });
  expect(outputs?.["switch-robot_child_lock-on"]?.description).toContain("buttons on the vacuum");
  expect(inputs?.["switch-robot_odd-on"]?.description).toBe("Turns this setting on or off. Home Assistant does not say what it does");
});

test("a setting that is not in the list says that it is not explained", async () => {
  const { inputs, outputs } = await definitionWith({ "number.thing_odd": { state: "3", category: "config", original: "Odd" } });
  expect(inputs?.["number-thing_odd"]?.description).toBe("Changes this setting. Home Assistant does not say what it does");
  expect(outputs?.["number-thing_odd"]?.description).toBe("What this setting is now. Home Assistant does not say what it does");
});

test("something that is on or off says what that means", async () => {
  const { outputs } = await definitionWith({
    "binary_sensor.door": { attributes: { device_class: "door" } },
    "binary_sensor.battery": { attributes: { device_class: "battery" } },
    "binary_sensor.power": { attributes: { device_class: "power" } },
    "sensor.battery": { state: "80", attributes: { device_class: "battery", unit_of_measurement: "%" } },
    "sensor.odd": { state: "7" },
  });
  expect(outputs?.["binary_sensor-door"]?.description).toBe("Whether the door is open");
  expect(outputs?.["binary_sensor-battery"]?.description).toBe("Whether the battery is low");
  expect(outputs?.["binary_sensor-power"]?.description).toBe("Whether there is power");
  expect(outputs?.["sensor-battery"]?.description).toBe("Battery level");
  expect(outputs?.["sensor-odd"]?.description).toBe("What the device reports. Home Assistant does not say more about it");
});

test("firmware is called what it says: that an update is available", async () => {
  const { outputs } = await definitionWith({ "update.thing": { platform: "shelly", category: "config", original: "Firmware", attributes: { device_class: "firmware" } } });
  expect(outputs?.["update-thing"]).toMatchObject({ name: "Update available", description: "Whether there is newer firmware for the device" });
});

test("a name that ends with update does not say it twice", async () => {
  const { outputs } = await definitionWith({ "update.nas": { platform: "synology_dsm", category: "diagnostic", original: "DSM update" } });
  expect(outputs?.["update-nas"]?.name).toBe("DSM update available");
});

test("a device with several sorts of firmware says which of them has an update", async () => {
  const firmware = { platform: "smlight", category: "config", attributes: { device_class: "firmware" } } as const;
  const { outputs } = await definitionWith({
    "update.core": { ...firmware, key: "core_update", original: "Core firmware" },
    "update.zigbee": { ...firmware, key: "zigbee_update", original: "Zigbee firmware" },
  });
  expect(outputs?.["update-core"]?.name).toBe("Core firmware update available");
  expect(outputs?.["update-zigbee"]?.name).toBe("Zigbee firmware update available");
});

test("a button that is known says what happens when it is pressed", async () => {
  const { calls } = await definitionWith({
    "button.start": { state: "unknown", platform: "fully_kiosk", key: "load_start_url", original: "Load start URL" },
    "button.odd": { state: "unknown", original: "Odd" },
  });
  expect(calls?.["button-start"]?.description).toBe("Opens the start page of Fully Kiosk Browser");
  expect(calls?.["button-odd"]?.description).toBe("Presses this button. Home Assistant does not say what it does");
});

test("what Home Assistant calls configuration is a setting, and how well the device is reached is about its connection", async () => {
  const { inputs, outputs, calls } = await definitionWith({
    "switch.thing": {},
    "number.thing_fade": { ...level, original: "Fade" },
    "button.thing_calibrate": { category: "config", original: "Calibrate" },
    "sensor.thing_signal": { state: "-60", category: "diagnostic", original: "Signal strength", attributes: { device_class: "signal_strength", unit_of_measurement: "dBm" } },
    "sensor.thing_link": { state: "90", category: "diagnostic", original: "Link quality", attributes: { unit_of_measurement: "lqi" } },
    "button.thing_identify": { category: "diagnostic", original: "Identify" },
    "sensor.thing_power": { state: "4", original: "Power" },
  });
  const groupOf = (ports: Record<string, { group?: string; name?: string }> | undefined, name: string) => Object.values(ports ?? {}).find((port) => port.name === name)?.group;
  expect([groupOf(inputs, "Fade"), groupOf(outputs, "Fade"), groupOf(calls, "Calibrate")]).toEqual(["setting", "setting", "setting"]);
  expect([groupOf(outputs, "Signal strength"), groupOf(outputs, "Link quality"), groupOf(outputs, "Available")]).toEqual(["connection", "connection", "connection"]);
  expect([groupOf(calls, "Identify"), groupOf(outputs, "Power")]).toEqual([undefined, undefined]);
});

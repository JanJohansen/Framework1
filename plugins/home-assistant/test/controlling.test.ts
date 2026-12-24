import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { F1Error, type LiveObject } from "@f1/sdk";
import type { FakeHome } from "./fake-home-assistant.ts";
import { runPlugin, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

// One device with several entities, as they are in a real home: a lamp with its settings and buttons.
let running: RunningPlugin;
let written: Mock<typeof console.error>;
beforeEach(() => {
  written = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  await running.stop();
  written.mockRestore();
});

const changed = 1700000000;
const id = "home-assistant/device/lamp";
const lamp = { id: "lamp", name: "Light 2", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] };
const on = (entity_id: string, original_name: string | null, more: object = {}) => ({ entity_id, original_name, name: null, area_id: null, device_id: "lamp", platform: "matter", entity_category: null, ...more });

const home: FakeHome = {
  devices: [lamp],
  registry: [
    on("light.light_2", null),
    on("number.old_name_power_on_level", "Power-on level", { entity_category: "config" }),
    on("select.light_2_power_on_behavior", "Light 2 Power-on behavior", { entity_category: "config" }),
    on("button.light_2_identify", "Identify", { entity_category: "diagnostic" }),
    on("button.light_2_restart", "Restart", { entity_category: "config" }),
    on("switch.light_2_child_lock", "Child lock", { name: "Keep the children out", entity_category: "config" }),
  ],
  entities: {
    "light.light_2": { state: "on", attributes: { supported_color_modes: ["color_temp", "hs"], min_color_temp_kelvin: 2202, max_color_temp_kelvin: 4000, brightness: 128, color_temp_kelvin: 2700 }, changed },
    "number.old_name_power_on_level": { state: "255", attributes: { min: 0, max: 255, step: 1 }, changed },
    "select.light_2_power_on_behavior": { state: "on", attributes: { options: ["on", "off", "previous"] }, changed },
    "button.light_2_identify": { state: "unknown", attributes: { device_class: "identify" }, changed },
    "button.light_2_restart": { state: "unknown", attributes: { device_class: "restart" }, changed },
    "switch.light_2_child_lock": { state: "off", changed },
  },
};

const read = async () => (await running.browser.get(id)) as LiveObject;
const namesOf = (ports: Readonly<Record<string, { name?: string }>> = {}) => Object.values(ports).map(({ name }) => name);
const set = (input: string, value: unknown) => running.browser.patch(id, { inputs: { [input]: { value } } });

/** Follows the device, and gives a function for how it is now. */
async function follow(): Promise<() => LiveObject | undefined> {
  const subscription = running.browser.subscribe(id);
  await subscription.ready;
  return () => subscription.data as LiveObject | undefined;
}

test("each port has the name that Home Assistant gives the entity, without the name of the device", async () => {
  running = await runPlugin(home);
  const { inputs, outputs, calls } = await running.describePorts("light.light_2");
  expect(namesOf(inputs).sort()).toEqual(["Brightness", "Colour", "Colour temperature", "Keep the children out", "On", "Power-on behavior", "Power-on level"]);
  expect(namesOf(outputs)).toEqual(["On", "Brightness", "Colour temperature", "Colour", "Keep the children out", "Power-on level", "Power-on behavior", "Available"]);
  expect(namesOf(calls)).toEqual(["Identify"]);
});

test("a new name of an entity is a new name of its ports", async () => {
  running = await runPlugin(home);
  const device = await follow();
  running.home.setLists({ registry: home.registry!.map((entry) => (entry.entity_id === "switch.light_2_child_lock" ? { ...entry, name: "Lock" } : entry)) });
  await waitUntil(() => namesOf(device()?.definition?.inputs).includes("Lock"));
});

test("entities with the same name are told apart", async () => {
  running = await runPlugin({
    devices: [lamp],
    registry: [on("event.button", "Button"), on("event.button_2", "Button"), on("sensor.battery", "Battery"), on("binary_sensor.battery", "Battery"), on("switch.a", null), on("light.b", null)],
    entities: Object.fromEntries(
      ["event.button", "event.button_2", "sensor.battery", "binary_sensor.battery", "switch.a", "light.b"].map((entityId) => [
        entityId,
        { state: "unknown", attributes: entityId.endsWith("battery") ? { device_class: "battery" } : {}, changed },
      ]),
    ),
  });
  expect(namesOf((await running.describePorts("light.b")).outputs)).toEqual(["On", "Switch", "Button", "Button 2", "Battery low", "Battery", "Available"]);
});

test("what can be set on a lamp, a switch and in the settings is sent to that entity alone", async () => {
  running = await runPlugin(home);
  const { definition } = await read();
  expect(definition?.inputs?.["colorTemperature"]?.valueType).toEqual({ type: "number@1", min: 2202, max: 4000, unit: "K" });
  expect(definition?.inputs?.["number-old_name_power_on_level"]?.valueType).toMatchObject({ type: "number@1", min: 0, max: 255 });
  for (const [input, value, service, data] of [
    ["colorTemperature", 3000, "light.turn_on", { color_temp_kelvin: 3000 }],
    ["color", { red: 255, green: 0, blue: 10 }, "light.turn_on", { rgb_color: [255, 0, 10] }],
    ["switch-light_2_child_lock-on", true, "switch.turn_on", undefined],
    ["switch-light_2_child_lock-on", false, "switch.turn_off", undefined],
    ["number-old_name_power_on_level", 100, "number.set_value", { value: 100 }],
    ["select-light_2_power_on_behavior", "previous", "select.select_option", { option: "previous" }],
  ] as const) {
    const count = running.home.calls.length;
    await set(input, value);
    await waitUntil(() => running.home.calls.length === count + 1);
    const entityId = input.includes("-") ? input.replace("-", ".").replace(/-on$/, "") : "light.light_2";
    expect(running.home.calls.at(-1)).toEqual({ service, entityId, ...(data && { data }) });
  }
});

test("a value outside the limits, or that is not a choice, is not sent", async () => {
  running = await runPlugin(home);
  const device = await follow();
  const errors = () => device()?.outputs.error?.value as string[];
  await set("number-old_name_power_on_level", 300);
  await waitUntil(() => errors().length > 0);
  expect(errors()[0]).toContain("300 is above the highest value, 255");
  await set("select-light_2_power_on_behavior", "dance");
  await waitUntil(() => errors().some((error) => error.startsWith("select-")));
  expect(running.home.calls).toEqual([]);
});

test("a button is a call that presses it, and one that restarts something is left out", async () => {
  running = await runPlugin(home);
  const device = await read();
  expect(Object.keys(device.calls ?? {})).toEqual(["button-light_2_identify"]);
  expect(Object.keys(device.outputs).filter((name) => name.startsWith("button"))).toEqual([]);
  await running.browser.call(`${id}:calls.button-light_2_identify`, {});
  expect(running.home.calls).toEqual([{ service: "button.press", entityId: "button.light_2_identify" }]);

  running.home.failWith("The lamp is asleep");
  const failure = await running.browser.call(`${id}:calls.button-light_2_identify`, {}).catch((error: unknown) => error);
  expect((failure as F1Error).message).toContain("The lamp is asleep");
});

test("a button cannot be pressed without contact", async () => {
  running = await runPlugin(home);
  const device = await follow();
  running.home.change("button.light_2_identify", { state: "unavailable", changed: changed + 10 });
  await waitUntil(() => Object.keys(device()?.calls ?? {}).length === 0);
  running.home.change("button.light_2_identify", { state: "unknown", changed: changed + 20 });
  await waitUntil(() => Object.keys(device()?.calls ?? {}).length === 1);
  running.home.goDown();
  await waitUntil(() => Object.keys(device()?.calls ?? {}).length === 0);
});

test("a device that is connected through another leads to it, if it is there", async () => {
  const outlet = (outletId: string, via: string) => ({ ...lamp, id: outletId, name: outletId, via_device_id: via });
  running = await runPlugin({ devices: [{ ...lamp, id: "strip" }, outlet("outlet", "strip"), outlet("lost", "gone")], entities: {} });
  const tagsOf = async (deviceId: string) => ((await running.browser.get(`home-assistant/device/${deviceId}`)) as LiveObject).tags ?? {};
  expect((await tagsOf("outlet"))["connected-via"]).toEqual(["home-assistant/device/strip"]);
  expect((await tagsOf("lost"))["connected-via"]).toBeUndefined();
});

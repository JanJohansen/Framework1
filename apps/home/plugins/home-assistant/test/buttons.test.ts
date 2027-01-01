import { afterEach, expect, spyOn, test } from "bun:test";
import type { OutputEvent } from "@f1/sdk";
import type { FakeHome } from "./fake-home-assistant.ts";
import { runPlugin, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

let running: RunningPlugin;
afterEach(() => running.stop());

const id = "home-assistant/device/remote";
const pressedAt = "2026-12-24T06:10:40.651+00:00";
const pressTypes = ["multi_press_1", "multi_press_2", "long_press", "long_release"];

const entry = (entity_id: string, original_name: string, more: object = {}) => ({ entity_id, original_name, area_id: null, device_id: "remote", platform: "matter", entity_category: null, translation_key: "button", ...more });
const position = { entity_category: "diagnostic", translation_key: "switch_current_position" };
const button = (state: string, event_type: string | null = null) => ({ state, attributes: { event_types: pressTypes, device_class: "button", event_type }, changed: 1700000000 });

/** A remote control with two buttons, as Home Assistant has them from Matter. */
const home: FakeHome = {
  devices: [{ id: "remote", name: "Remote", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] }],
  registry: [
    entry("sensor.remote_battery", "Battery", { entity_category: "diagnostic", translation_key: null }),
    entry("sensor.remote_position_1", "Current switch position (1)", position),
    entry("sensor.remote_position_2", "Current switch position (2)", position),
    entry("event.remote_button_1", "Button (1)"),
    entry("event.remote_button_2", "Button (2)"),
  ],
  entities: {
    "sensor.remote_battery": { state: "80", attributes: { device_class: "battery", unit_of_measurement: "%" }, changed: 1700000000 },
    "sensor.remote_position_1": { state: "0", attributes: { state_class: "measurement" }, changed: 1700000000 },
    "sensor.remote_position_2": { state: "1", attributes: { state_class: "measurement" }, changed: 1700000000 },
    "event.remote_button_1": button(pressedAt, "multi_press_1"),
    "event.remote_button_2": button("unknown"),
  },
};

/** Collects the presses of a button from now on. */
async function presses(port: string) {
  const events: OutputEvent[] = [];
  const subscription = running.browser.subscribe(`${id}:outputs.${port}`);
  subscription.onEvent((event) => events.push(event));
  await subscription.ready;
  return events;
}

test("a button is an event output whose data is the type of press, with a name that can be read", async () => {
  running = await runPlugin(home);
  const { type, outputs } = await running.read("device/remote");
  expect(type).toEqual(["push-button@1", "device@1"]);
  expect(outputs["event-remote_button_1"]).toBeUndefined();
  expect((await running.browser.describe(id)).outputs["event-remote_button_1"]).toEqual({
    portType: "event",
    name: "Button 1",
    description: "Sent each time the button is used, with how it was pressed",
    valueType: {
      type: "enum@1",
      choices: [
        { value: "multi_press_1", name: "Pressed once" },
        { value: "multi_press_2", name: "Pressed twice" },
        { value: "long_press", name: "Held down" },
        { value: "long_release", name: "Released after it was held down" },
      ],
    },
    recording: true,
  });
});

test("a press is sent when it happens, also the same press again, and also the first one ever", async () => {
  running = await runPlugin(home);
  const [first, second] = [await presses("event-remote_button_1"), await presses("event-remote_button_2")];
  running.home.change("event.remote_button_1", { state: "2026-12-24T06:11:00.000+00:00", attributes: { event_type: "multi_press_1" }, changed: 1700000100 });
  running.home.change("event.remote_button_1", { state: "2026-12-24T06:11:02.500+00:00", attributes: { event_type: "multi_press_1" }, changed: 1700000102 });
  running.home.change("event.remote_button_2", { state: "2026-12-24T06:11:03.000+00:00", attributes: { event_type: "long_press" }, changed: 1700000103 });
  await waitUntil(() => first.length === 2 && second.length === 1);
  expect(first).toEqual([
    { data: "multi_press_1", ts: Date.parse("2026-12-24T06:11:00Z"), from: "home-assistant" },
    { data: "multi_press_1", ts: Date.parse("2026-12-24T06:11:02.5Z"), from: "home-assistant" },
  ]);
  expect(second[0]).toMatchObject({ data: "long_press" });
});

test("two events of the same button in the same millisecond are both sent", async () => {
  running = await runPlugin(home);
  const events = await presses("event-remote_button_1");
  const state = "2026-12-24T06:11:00.000+00:00";
  running.home.change("event.remote_button_1", { state, attributes: { event_type: "long_press" }, changed: 1700000100 });
  running.home.change("event.remote_button_1", { state, attributes: { event_type: "long_release" }, changed: 1700000100 });
  await waitUntil(() => events.length === 2);
  expect(events.map(({ data }) => data)).toEqual(["long_press", "long_release"]);
});

test("an old press is not sent again when the contact returns, and one from while it was lost has its own time", async () => {
  const written = spyOn(console, "error").mockImplementation(() => {});
  running = await runPlugin({ ...home, entities: { ...home.entities, "event.remote_button_2": button("unavailable") } });
  const [first, second] = [await presses("event-remote_button_1"), await presses("event-remote_button_2")];
  // The battery has been changed, and Home Assistant remembers the presses from before.
  running.home.change("event.remote_button_1", { state: "unavailable", changed: 1700000100 });
  running.home.change("event.remote_button_1", { state: pressedAt, attributes: { event_type: "multi_press_1" }, changed: 1700000101 });
  running.home.change("event.remote_button_2", { state: pressedAt, attributes: { event_type: "long_press" }, changed: 1700000101 });
  const device = await running.follow("device/remote");
  running.home.goDown();
  await device.until((object) => object?.outputs.available?.value === false);
  running.home.comeBack({ ...home.entities, "event.remote_button_1": button("2026-12-24T07:00:00.000+00:00", "long_press"), "event.remote_button_2": button(pressedAt, "long_press") });
  await waitUntil(() => first.length === 1);
  expect(first[0]).toEqual({ data: "long_press", ts: Date.parse("2026-12-24T07:00:00Z"), from: "home-assistant" });
  expect(second).toEqual([]);
  written.mockRestore();
});

test("whether a button is held down right now is an output beside it, and not among what is for finding faults", async () => {
  running = await runPlugin(home);
  const { outputs } = await running.browser.describe(id);
  expect(Object.values(outputs).map(({ name }) => name)).toEqual(["Button 1", "Button 2", "Button 1 is held down", "Button 2 is held down", "Battery", "Available", "Error"]);
  expect(outputs["sensor-remote_position_1"]).toMatchObject({ portType: "state", valueType: "boolean@1", description: "Whether the button is held down right now" });
  const device = await running.follow("device/remote");
  expect(device.data?.outputs["sensor-remote_position_1"]?.value).toBe(false);
  expect(device.data?.outputs["sensor-remote_position_2"]?.value).toBe(true);
  running.home.change("sensor.remote_position_1", { state: "1", changed: 1700000200 });
  await device.until((object) => object?.outputs["sensor-remote_position_1"]?.value === true);
});

test("a switch with positions and without buttons keeps its position as a number", async () => {
  running = await runPlugin({ ...home, registry: home.registry!.filter((entity) => !String(entity.entity_id).startsWith("event.")) });
  expect((await running.browser.describe(id)).outputs["sensor-remote_position_1"]).toMatchObject({ valueType: "number@1", name: "Current switch position 1" });
});

test("an event that is not a press is an event too, but its device has no buttons", async () => {
  running = await runPlugin({
    ...home,
    registry: [entry("event.backup", "Automatic backup", { platform: "backup", translation_key: "automatic_backup_event" })],
    entities: { "event.backup": { state: pressedAt, attributes: { event_types: ["completed", "failed", "in_progress"], event_type: "completed" }, changed: 1700000000 } },
  });
  expect((await running.read("device/remote")).type).toEqual(["device@1"]);
  expect((await running.browser.describe(id)).outputs["event-backup"]).toMatchObject({ portType: "event", name: "Automatic backup", valueType: { choices: [{ name: "Completed" }, { name: "Failed" }, { name: "In progress" }] } });
});

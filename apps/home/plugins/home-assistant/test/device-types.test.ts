import { afterEach, expect, test } from "bun:test";
import { runPlugin, type RunningPlugin } from "./running-plugin.ts";

let running: RunningPlugin;
afterEach(() => running.stop());

interface MadeUpEntity {
  id: string;
  /** What the integration calls it. The entity that a device is for has no name. */
  original?: string;
  category?: "config" | "diagnostic";
  attributes?: Record<string, unknown>;
  state?: string;
}

/** The types and the outputs of one device with these entities, without what every device has. */
function deviceWith(...entities: MadeUpEntity[]) {
  return deviceCalled(null, ...entities);
}

/** The same for a device that the user has given a name. */
async function deviceCalled(nameByUser: string | null, ...entities: MadeUpEntity[]) {
  running = await runPlugin({
    entities: Object.fromEntries(entities.map(({ id, state = "on", attributes = {} }) => [id, { state, attributes, changed: 1700000000 }])),
    registry: entities.map(({ id, original, category }) => ({ entity_id: id, area_id: null, device_id: "thing", platform: "test", entity_category: category ?? null, original_name: original ?? null })),
    devices: [{ id: "thing", name: "Thing", name_by_user: nameByUser, area_id: null, disabled_by: null, identifiers: [] }],
  });
  const { type } = await running.read("device/thing");
  expect(type.at(-1)).toBe("device@1");
  const { outputs } = await running.browser.describe("home-assistant/device/thing");
  // Without `available` and `error`, which every device has.
  return { types: type.slice(0, -1), outputs: Object.keys(outputs).slice(0, -2) };
}

test("an outlet can be switched, and its measurements keep the names of their entities", async () => {
  expect(await deviceWith({ id: "switch.plug" }, { id: "sensor.plug_power", original: "Power", state: "4" }, { id: "switch.plug_led", original: "LED", category: "config" })).toEqual({
    types: ["switchable@1"],
    outputs: ["on", "sensor-plug_power", "switch-plug_led-on"],
  });
});

test("an outlet whose only switch has a plain name is an outlet too", async () => {
  expect(await deviceWith({ id: "switch.plug_socket_1", original: "Socket 1" })).toEqual({ types: ["switchable@1"], outputs: ["on"] });
});

test("a switch for something else does not turn its device on and off", async () => {
  expect(await deviceWith({ id: "switch.bridge_permit_join", original: "Permit join" })).toEqual({ types: [], outputs: ["switch-bridge_permit_join-on"] });
  await running.stop();
  expect(await deviceWith({ id: "switch.robot_child_lock", category: "config" })).toEqual({ types: [], outputs: ["switch-robot_child_lock-on"] });
});

test("a device with several lamps, all with names, has lamps, but no port that turns it on", async () => {
  expect(await deviceWith({ id: "light.thing_left", original: "Left" }, { id: "light.thing_right", original: "Right" })).toEqual({
    types: ["light@1"],
    outputs: ["light-thing_left-on", "light-thing_right-on"],
  });
});

test("of several lamps, the one without a name is the one that the device is for", async () => {
  expect(await deviceWith({ id: "light.thing_night", original: "Night light" }, { id: "light.thing" })).toEqual({
    types: ["light@1", "switchable@1"],
    outputs: ["on", "light-thing_night-on"],
  });
});

test("a new name for the device does not change what its ports are called, since values are recorded under that", async () => {
  expect(await deviceCalled("Night light", { id: "light.thing_night", original: "Night light" }, { id: "light.thing" })).toEqual({
    types: ["light@1", "switchable@1"],
    outputs: ["on", "light-thing_night-on"],
  });
});

test("a lamp with a switch is a lamp", async () => {
  const { types, outputs } = await deviceWith({ id: "switch.thing" }, { id: "light.thing" });
  expect(types).toEqual(["light@1", "switchable@1"]);
  expect(outputs).toEqual(["on", "switch-thing-on"]);
});

test("a power strip that measures is no sensor, although no single outlet is what it is for", async () => {
  const outlets: MadeUpEntity[] = [{ id: "switch.strip_left", original: "Left" }, { id: "switch.strip_right", original: "Right" }];
  expect((await deviceWith(...outlets, { id: "sensor.strip_power", original: "Power", state: "4" })).types).toEqual([]);
});

test("a device says what it is, and only one that is nothing else is a sensor", async () => {
  expect((await deviceWith({ id: "camera.thing", state: "idle" }, { id: "binary_sensor.thing_motion" }, { id: "media_player.thing", state: "idle" })).types.sort()).toEqual(["camera@1", "media-player@1"]);
  await running.stop();
  expect((await deviceWith({ id: "binary_sensor.thing_motion" }, { id: "sensor.thing_battery", category: "diagnostic", state: "80" })).types).toEqual(["sensor@1"]);
  await running.stop();
  expect((await deviceWith({ id: "vacuum.thing", state: "docked" }, { id: "sensor.thing_area", state: "3" })).types).toEqual(["vacuum@1"]);
  await running.stop();
  // Something that only has settings and diagnostics does not say what it is.
  expect((await deviceWith({ id: "sensor.thing_signal", category: "diagnostic", state: "3" })).types).toEqual([]);
});

test("everything that can be switched is found by its type, whatever it is", async () => {
  const device = (id: string) => ({ id, name: id, name_by_user: null, area_id: null, disabled_by: null, identifiers: [] });
  const entity = (entity_id: string, device_id: string) => ({ entity_id, area_id: null, device_id, platform: "test", entity_category: null, original_name: null });
  running = await runPlugin({
    entities: {
      "light.a": { state: "on", attributes: { supported_color_modes: ["brightness"] }, changed: 1 },
      "switch.b": { state: "off", changed: 1 },
      "sensor.c": { state: "1", changed: 1 },
    },
    registry: [entity("light.a", "a"), entity("switch.b", "b"), entity("sensor.c", "c")],
    devices: ["a", "b", "c"].map(device),
  });
  const found = async (type: string) => Object.keys(await running.browser.get({ type })).map((id) => id.split("/").at(-1)).sort();
  expect(await found("switchable@1")).toEqual(["a", "b"]);
  expect(await found("dimmable-light@1")).toEqual(["a"]);
  expect(await found("device@1")).toEqual(["a", "b", "c"]);
});

test("when another lamp becomes the one that the device is for, its value is shown, also when it is the older one", async () => {
  const lamps = [
    { entity_id: "light.lamp", area_id: null, device_id: "thing", platform: "test", entity_category: null, original_name: null },
    { entity_id: "light.lamp_backlight", area_id: null, device_id: "thing", platform: "test", entity_category: null, original_name: "Backlight" },
  ];
  const device = { id: "thing", name: "Thing", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] };
  running = await runPlugin({
    entities: { "light.lamp": { state: "on", changed: 1700000500 }, "light.lamp_backlight": { state: "off", changed: 1700000000 } },
    registry: lamps,
    devices: [device],
  });
  expect((await running.read("device/thing")).outputs.on).toEqual({ value: true, ts: 1700000500000 });
  const followed = await running.follow("device/thing");
  running.home.setLists({ registry: [{ ...lamps[0]!, device_id: "child" }, lamps[1]!], devices: [device, { ...device, id: "child", name: "Child" }] });
  await followed.until((object) => object?.outputs["light-lamp_backlight-on"] === undefined);
  expect((await running.read("device/thing")).outputs.on).toMatchObject({ value: false });
  expect((await running.read("device/child")).outputs.on).toEqual({ value: true, ts: 1700000500000 });
});

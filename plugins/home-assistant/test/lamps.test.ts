import { afterEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import type { FakeHome, FakeHomeAssistant } from "./fake-home-assistant.ts";
import { deviceOfEntity, runPlugin, withDeviceForEachEntity, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

let running: RunningPlugin;
let browser: Client;
let home: FakeHomeAssistant;

afterEach(() => running.stop());

async function start(madeUp: FakeHome) {
  running = await runPlugin(withDeviceForEachEntity(madeUp));
  ({ browser, home } = running);
}

const follow = (entityId: string) => running.follow(entityId);

const dimmable = { friendly_name: "Reading lamp", supported_color_modes: ["brightness"] };

test("a lamp becomes an object with its ID, name, tags, types and values", async () => {
  await start({
    entities: {
      "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 128 }, changed: 1700000000.12, updated: 1700000002.5 },
    },
    registry: [{ entity_id: "light.reading_lamp", area_id: null, device_id: "d1", platform: "hue", entity_category: null }],
    devices: [{ id: "d1", name: "Hue lamp 1", name_by_user: "Armchair lamp", area_id: "living_room" }],
    areas: [{ area_id: "living_room", name: "Living room" }],
  });

  const lamp = await running.read("light.reading_lamp");
  expect(lamp).toMatchObject({ tags: { room: ["Living room"], device: ["Armchair lamp"], integration: ["hue"], domain: ["light"] } });
  expect(lamp).toEqual({
    id: "home-assistant/light.reading_lamp",
    type: ["dimmable-light@1", "light@1", "switchable@1", "home-assistant.entity@1"],
    name: "Reading lamp",
    tags: expect.anything(),
    owner: "home-assistant",
    online: true,
    inputs: { on: {}, brightness: {} },
    outputs: {
      on: { value: true, ts: 1700000000120 },
      brightness: { value: 50.2, ts: 1700000002500 },
      attributes: { onDemand: true },
      error: { value: [], ts: expect.any(Number) },
    },
  });
});

test("the room is that of the entity, or otherwise that of its device", async () => {
  const lamp = { state: "off", attributes: { supported_color_modes: ["onoff"] }, changed: 1700000000 };
  await start({
    entities: { "light.own": lamp, "light.of_device": lamp, "light.nowhere": lamp },
    registry: [
      { entity_id: "light.own", area_id: "garden", device_id: "d1", platform: "hue", entity_category: "config" },
      { entity_id: "light.of_device", area_id: null, device_id: "d1", platform: "hue", entity_category: null },
      { entity_id: "light.nowhere", area_id: null, device_id: null, platform: "template", entity_category: null },
    ],
    devices: [{ id: "d1", name: "Lamp", name_by_user: null, area_id: "kitchen" }],
    areas: [
      { area_id: "kitchen", name: "Kitchen" },
      { area_id: "garden", name: "Garden" },
    ],
  });
  const tagsOf = async (entityId: string) => (await browser.get(`home-assistant/${entityId}` as const) as LiveObject).tags;
  expect(await tagsOf("light.own")).toMatchObject({ room: ["Garden"], device: ["Lamp"], integration: ["hue"], domain: ["light"], category: ["config"] });
  expect(await tagsOf("light.of_device")).toMatchObject({ room: ["Kitchen"], device: ["Lamp"], integration: ["hue"], domain: ["light"] });
  // A light without a device has no object, whatever its tags would have been.
  expect(Object.keys(await browser.get({ tags: { domain: "light" } })).sort()).toEqual(["home-assistant/light.of_device", "home-assistant/light.own"]);
});

test("a lamp has the types that fit what it can do", async () => {
  const modes: Record<string, string[]> = {
    simple: ["onoff"],
    dimmable: ["brightness"],
    white: ["color_temp"],
    color: ["hs"],
    everything: ["color_temp", "xy"],
    rgbw: ["rgbw"],
  };
  const entities = Object.entries(modes).map(([name, supported]) => {
    return [`light.${name}`, { state: "off", attributes: { supported_color_modes: supported }, changed: 1700000000 }];
  });
  await start({ entities: Object.fromEntries(entities) });

  const abilities: Record<string, string[]> = {};
  for (const name of Object.keys(modes)) {
    const { type } = (await browser.get(`home-assistant/light.${name}` as const)) as LiveObject;
    expect(type.slice(-3)).toEqual(["light@1", "switchable@1", "home-assistant.entity@1"]);
    abilities[name] = type.slice(0, -3);
  }
  expect(abilities).toEqual({
    simple: [],
    dimmable: ["dimmable-light@1"],
    white: ["color-temperature-light@1", "dimmable-light@1"],
    color: ["color-light@1", "dimmable-light@1"],
    everything: ["color-light@1", "color-temperature-light@1", "dimmable-light@1"],
    rgbw: ["color-light@1", "dimmable-light@1"],
  });
});

test("brightness is a percentage, colour is RGB, and colour temperature is in K", async () => {
  await start({
    entities: {
      "light.white": {
        state: "on",
        attributes: { supported_color_modes: ["color_temp", "hs"], color_mode: "color_temp", brightness: 255, color_temp_kelvin: 2700, rgb_color: [255, 167, 88] },
        changed: 1700000000,
      },
    },
  });
  expect(await browser.get("home-assistant/light.white:outputs")).toMatchObject({
    on: { value: true },
    brightness: { value: 100 },
    colorTemperature: { value: 2700 },
    color: { value: { red: 255, green: 167, blue: 88 } },
  });
});

test("changes in Home Assistant reach the object, with the time from there", async () => {
  await start({ entities: { "light.reading_lamp": { state: "off", attributes: { ...dimmable, brightness: null }, changed: 1700000000 } } });
  const lamp = await follow("light.reading_lamp");
  expect(lamp.data?.outputs.on).toEqual({ value: false, ts: 1700000000000 });
  expect(lamp.data?.outputs.brightness?.value).toBeUndefined();

  home.change("light.reading_lamp", { state: "on", attributes: { brightness: 51 }, changed: 1700000010 });
  await lamp.until((object) => object?.outputs.on?.value === true);
  expect(lamp.data?.outputs).toMatchObject({ on: { ts: 1700000010000 }, brightness: { value: 20, ts: 1700000010000 } });

  // Only an attribute has changed, so the lamp has still been on since the time before.
  home.change("light.reading_lamp", { attributes: { brightness: 102 }, updated: 1700000020 });
  await lamp.until((object) => object?.outputs.brightness?.value === 40);
  expect(lamp.data?.outputs).toMatchObject({ on: { value: true, ts: 1700000010000 }, brightness: { ts: 1700000020000 } });

  home.change("light.reading_lamp", { attributes: { friendly_name: "Armchair" }, updated: 1700000030 });
  await lamp.until((object) => object?.name === "Armchair");
  expect(lamp.data?.outputs.brightness).toEqual({ value: 40, ts: 1700000020000 });

  home.change("light.reading_lamp", { state: "off", removedAttributes: ["brightness"], changed: 1700000040 });
  await lamp.until((object) => object?.outputs.on?.value === false);
  expect(lamp.data?.outputs.brightness).toEqual({ ts: 1700000040000 });
});

test("a change that does not concern the object sends nothing", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000000 } } });
  const lamp = browser.subscribe("home-assistant/light.reading_lamp");
  await lamp.ready;
  const seen: unknown[] = [];
  lamp.onChange((data) => seen.push(data?.name));
  home.change("light.reading_lamp", { attributes: { effect: "candle" }, updated: 1700000010 });
  home.change("light.reading_lamp", { attributes: { friendly_name: "Armchair" }, updated: 1700000020 });
  await waitUntil(() => seen.length > 0);
  expect(seen).toEqual(["Armchair"]);
});

test("a new lamp in Home Assistant appears, and a removed one disappears", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: dimmable, changed: 1700000000 } } });
  const lamps = browser.subscribe({ type: "light@1" }, ["outputs.on"]);
  await lamps.ready;

  // Each new entity has a device, since an entity without one gets no object.
  const lightOnDevice = deviceOfEntity("light.reading_lamp");
  const newLight = deviceOfEntity("light.new");
  const newSwitch = deviceOfEntity("switch.new");
  running.home.setLists({
    registry: [lightOnDevice.registry, newLight.registry, newSwitch.registry],
    devices: [lightOnDevice.device, newLight.device, newSwitch.device],
  });
  home.add("light.new", { state: "on", attributes: { supported_color_modes: ["onoff"] }, changed: 1700000000 });
  home.add("switch.new", { state: "on", changed: 1700000000 });
  await waitUntil(() => lamps.data["home-assistant/light.new"]?.outputs.on?.value === true);

  home.remove("light.reading_lamp");
  home.remove("switch.new");
  await waitUntil(() => lamps.data["home-assistant/light.reading_lamp"] === undefined);
  expect(Object.keys(lamps.data)).toEqual(["home-assistant/light.new"]);
});

test("unknown removes the value", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000000 } } });
  const lamp = await follow("light.reading_lamp");
  home.change("light.reading_lamp", { state: "unknown", removedAttributes: ["brightness"], changed: 1700000010 });
  await lamp.until((object) => object?.outputs.on?.value === undefined);
  expect(lamp.data?.outputs).toMatchObject({ on: { ts: 1700000010000 }, brightness: { ts: 1700000010000 }, error: { value: [] } });

  home.change("light.reading_lamp", { state: "off", changed: 1700000010.001 });
  await lamp.until((object) => object?.outputs.on?.value === false);
});

test("unavailable keeps the last value and is explained in error, until contact returns", async () => {
  const entities = {
    "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000000 },
    "light.unplugged": { state: "unavailable", attributes: { supported_color_modes: ["brightness"] }, changed: 1700000000 },
  };
  await start({ entities });
  const lamp = await follow("light.reading_lamp");
  const noContact = ["Home Assistant has no contact with it"];
  const unplugged = (await browser.get("home-assistant/light.unplugged")) as LiveObject;
  expect(unplugged.outputs).toEqual({ attributes: { onDemand: true }, error: { value: noContact, ts: expect.any(Number) } });
  expect(unplugged.type).toContain("dimmable-light@1");

  home.change("light.reading_lamp", { state: "unavailable", removedAttributes: ["brightness", "supported_color_modes"], changed: 1700000010 });
  await lamp.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  expect(lamp.data?.type).toContain("dimmable-light@1");
  expect(lamp.data?.outputs).toEqual({
    on: { value: true, ts: 1700000000000 },
    brightness: { value: 20, ts: 1700000000000 },
    attributes: { onDemand: true },
    error: { value: noContact, ts: expect.any(Number) },
  });

  home.change("light.reading_lamp", { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000020 });
  await lamp.until((object) => (object?.outputs.error?.value as string[]).length === 0);
  expect(lamp.data?.outputs.on?.value).toBe(true);
});

test("the plugin sends only read commands to Home Assistant", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: dimmable, changed: 1700000000 } } });
  expect(home.received.shift()).toBe("auth");
  const allowed = ["subscribe_events", "config/entity_registry/list", "config/device_registry/list", "config/area_registry/list", "subscribe_entities", "get_config"];
  expect(new Set(home.received)).toEqual(new Set(allowed));
});

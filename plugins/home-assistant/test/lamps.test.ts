import { afterEach, expect, test } from "bun:test";
import type { Client, LiveObject } from "@f1/sdk";
import { portName } from "../src/plugin-server/entity-ports.ts";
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

const dimmable = { friendly_name: "Reading lamp", supported_color_modes: ["brightness"] };

/** The names of the ports that a device has, without its attributes and error, which every device has. */
const portsOf = (device: LiveObject) => Object.keys(device.definition?.outputs ?? {}).filter((name) => !name.endsWith("-attributes"));

test("a lamp is ports of its device: its inputs, its values, and its attributes on demand", async () => {
  await start({
    entities: {
      "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 128 }, changed: 1700000000.12, updated: 1700000002.5 },
    },
    registry: [{ entity_id: "light.reading_lamp", area_id: null, device_id: "d1", platform: "hue", entity_category: null }],
    devices: [{ id: "d1", name: "Hue lamp 1", name_by_user: "Armchair lamp", area_id: "living_room" }],
    areas: [{ area_id: "living_room", name: "Living room" }],
  });

  const lamp = await running.readPorts("light.reading_lamp");
  expect(lamp).toMatchObject({
    id: "home-assistant/device/d1",
    type: ["home-assistant.device@1"],
    name: "Armchair lamp",
    tags: { room: ["Living room"], integration: ["hue"] },
    owner: "home-assistant",
    online: true,
    inputs: { [portName("light.reading_lamp", "on")]: {}, [portName("light.reading_lamp", "brightness")]: {} },
    outputs: {
      [portName("light.reading_lamp", "on")]: { value: true, ts: 1700000000120 },
      [portName("light.reading_lamp", "brightness")]: { value: 50.2, ts: 1700000002500 },
      [portName("light.reading_lamp", "attributes")]: { onDemand: true },
      error: { value: [] },
    },
  });
});

test("the room of a device is its area, and a device without one has no room", async () => {
  const lamp = { state: "off", attributes: { supported_color_modes: ["onoff"] }, changed: 1700000000 };
  await start({
    entities: { "light.kitchen": lamp, "light.nowhere": lamp },
    registry: [
      { entity_id: "light.kitchen", area_id: null, device_id: "d1", platform: "hue", entity_category: null },
      { entity_id: "light.nowhere", area_id: null, device_id: "d2", platform: "template", entity_category: null },
    ],
    devices: [
      { id: "d1", name: "Lamp", name_by_user: null, area_id: "kitchen" },
      { id: "d2", name: "Other", name_by_user: null, area_id: null },
    ],
    areas: [{ area_id: "kitchen", name: "Kitchen" }],
  });
  expect((await running.read("device/d1")).tags).toEqual({ room: ["Kitchen"], integration: ["hue"] });
  expect((await running.read("device/d2")).tags).toEqual({ integration: ["template"] });
});

test("a lamp has the ports that fit what it can do", async () => {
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

  const on = (name: string) => portName(`light.${name}`, "on");
  const brightness = (name: string) => portName(`light.${name}`, "brightness");
  const colorTemperature = (name: string) => portName(`light.${name}`, "colorTemperature");
  const color = (name: string) => portName(`light.${name}`, "color");
  expect(portsOf(await running.readPorts("light.simple"))).toEqual([on("simple")]);
  expect(portsOf(await running.readPorts("light.dimmable"))).toEqual([on("dimmable"), brightness("dimmable")]);
  expect(portsOf(await running.readPorts("light.white"))).toEqual([on("white"), brightness("white"), colorTemperature("white")]);
  expect(portsOf(await running.readPorts("light.color"))).toEqual([on("color"), brightness("color"), color("color")]);
  expect(portsOf(await running.readPorts("light.everything"))).toEqual([
    on("everything"),
    brightness("everything"),
    colorTemperature("everything"),
    color("everything"),
  ]);
  expect(portsOf(await running.readPorts("light.rgbw"))).toEqual([on("rgbw"), brightness("rgbw"), color("rgbw")]);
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
  expect((await running.readPorts("light.white")).outputs).toMatchObject({
    [portName("light.white", "on")]: { value: true },
    [portName("light.white", "brightness")]: { value: 100 },
    [portName("light.white", "colorTemperature")]: { value: 2700 },
    [portName("light.white", "color")]: { value: { red: 255, green: 167, blue: 88 } },
  });
});

test("changes in Home Assistant reach the ports, with the time from there", async () => {
  await start({ entities: { "light.reading_lamp": { state: "off", attributes: { ...dimmable, brightness: null }, changed: 1700000000 } } });
  const on = portName("light.reading_lamp", "on");
  const brightness = portName("light.reading_lamp", "brightness");
  const lamp = await running.followPorts("light.reading_lamp");
  expect(lamp.data?.outputs[on]).toEqual({ value: false, ts: 1700000000000 });
  expect(lamp.data?.outputs[brightness]?.value).toBeUndefined();

  home.change("light.reading_lamp", { state: "on", attributes: { brightness: 51 }, changed: 1700000010 });
  await lamp.until((object) => object?.outputs[on]?.value === true);
  expect(lamp.data?.outputs).toMatchObject({ [on]: { ts: 1700000010000 }, [brightness]: { value: 20, ts: 1700000010000 } });

  // Only an attribute has changed, so the lamp has still been on since the time before.
  home.change("light.reading_lamp", { attributes: { brightness: 102 }, updated: 1700000020 });
  await lamp.until((object) => object?.outputs[brightness]?.value === 40);
  expect(lamp.data?.outputs).toMatchObject({ [on]: { value: true, ts: 1700000010000 }, [brightness]: { ts: 1700000020000 } });

  home.change("light.reading_lamp", { state: "off", removedAttributes: ["brightness"], changed: 1700000040 });
  await lamp.until((object) => object?.outputs[on]?.value === false);
  expect(lamp.data?.outputs[brightness]).toEqual({ ts: 1700000040000 });
});

test("a change that does not concern the lamp sends nothing", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000000 } } });
  const lamp = browser.subscribe(`home-assistant/device/${deviceOfEntity("light.reading_lamp").device.id}`);
  await lamp.ready;
  const seen: unknown[] = [];
  lamp.onChange((data) => seen.push(data?.definition?.outputs?.[portName("light.reading_lamp", "on")]?.description));
  home.change("light.reading_lamp", { attributes: { effect: "candle" }, updated: 1700000010 });
  home.change("light.reading_lamp", { attributes: { friendly_name: "Armchair" }, updated: 1700000020 });
  home.change("light.reading_lamp", { state: "off", changed: 1700000030 });
  await waitUntil(() => seen.length > 0);
  expect(seen).toEqual(["Whether the light is on"]);
});

test("the ports of a lamp say what they are, whatever the lamp is called", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51, friendly_name: "Armchair" }, changed: 1700000000 } } });
  const lamp = browser.subscribe(`home-assistant/device/${deviceOfEntity("light.reading_lamp").device.id}`);
  await lamp.ready;
  expect(lamp.data?.definition?.inputs?.["light-reading_lamp-on"]?.description).toBe("Turns the light on or off");
  expect(lamp.data?.definition?.inputs?.["light-reading_lamp-brightness"]?.description).toBe("Sets the desired brightness of the light");
  expect(lamp.data?.definition?.outputs?.["light-reading_lamp-on"]?.description).toBe("Whether the light is on");
  expect(lamp.data?.definition?.outputs?.["light-reading_lamp-brightness"]?.description).toBe("Actual brightness of the light");
});

test("a new lamp in Home Assistant appears on its device, and a removed one leaves its device", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: dimmable, changed: 1700000000 } } });
  const devices = browser.subscribe({ type: "home-assistant.device@1" }, ["outputs"]);
  await devices.ready;

  // Each new entity has a device, since an entity without one has no port.
  const lightOnDevice = deviceOfEntity("light.reading_lamp");
  const newLight = deviceOfEntity("light.new");
  const newSwitch = deviceOfEntity("switch.new");
  running.home.setLists({
    registry: [lightOnDevice.registry, newLight.registry, newSwitch.registry],
    devices: [lightOnDevice.device, newLight.device, newSwitch.device],
  });
  home.add("light.new", { state: "on", attributes: { supported_color_modes: ["onoff"] }, changed: 1700000000 });
  home.add("switch.new", { state: "on", changed: 1700000000 });
  const newOn = portName("light.new", "on");
  await waitUntil(() => devices.data?.[`home-assistant/device/${newLight.device.id}`]?.outputs[newOn]?.value === true);

  home.remove("light.reading_lamp");
  home.remove("switch.new");
  const reading = portName("light.reading_lamp", "on");
  await waitUntil(() => devices.data?.[`home-assistant/device/${lightOnDevice.device.id}`]?.outputs[reading] === undefined);
});

test("unknown removes the value", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000000 } } });
  const on = portName("light.reading_lamp", "on");
  const brightness = portName("light.reading_lamp", "brightness");
  const lamp = await running.followPorts("light.reading_lamp");
  home.change("light.reading_lamp", { state: "unknown", removedAttributes: ["brightness"], changed: 1700000010 });
  await lamp.until((object) => object?.outputs[on]?.value === undefined);
  expect(lamp.data?.outputs).toMatchObject({ [on]: { ts: 1700000010000 }, [brightness]: { ts: 1700000010000 }, error: { value: [] } });

  home.change("light.reading_lamp", { state: "off", changed: 1700000010.001 });
  await lamp.until((object) => object?.outputs[on]?.value === false);
});

test("unavailable keeps the last value and is explained in error, until contact returns", async () => {
  const entities = {
    "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000000 },
    "light.unplugged": { state: "unavailable", attributes: { supported_color_modes: ["brightness"] }, changed: 1700000000 },
  };
  await start({ entities });
  const on = portName("light.reading_lamp", "on");
  const brightness = portName("light.reading_lamp", "brightness");
  const lamp = await running.followPorts("light.reading_lamp");
  const noContact = ["light-unplugged-on: Home Assistant has no contact with it"];
  const unplugged = await running.readPorts("light.unplugged");
  expect(unplugged.outputs.error?.value).toEqual(noContact);
  expect(unplugged.outputs[portName("light.unplugged", "attributes")]).toEqual({ onDemand: true });
  expect(portsOf(unplugged)).toContain(portName("light.unplugged", "brightness"));

  home.change("light.reading_lamp", { state: "unavailable", removedAttributes: ["brightness", "supported_color_modes"], changed: 1700000010 });
  await lamp.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  expect(portsOf(lamp.data!)).toContain(brightness);
  expect(lamp.data?.outputs).toMatchObject({
    [on]: { value: true, ts: 1700000000000 },
    [brightness]: { value: 20, ts: 1700000000000 },
    error: { value: ["light-reading_lamp-on: Home Assistant has no contact with it"] },
  });

  home.change("light.reading_lamp", { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000020 });
  await lamp.until((object) => (object?.outputs.error?.value as string[]).length === 0);
  expect(lamp.data?.outputs[on]?.value).toBe(true);
});

test("the plugin sends only read commands to Home Assistant", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: dimmable, changed: 1700000000 } } });
  expect(home.received.shift()).toBe("auth");
  const allowed = ["subscribe_events", "config/entity_registry/list", "config/device_registry/list", "config/area_registry/list", "subscribe_entities", "get_config"];
  expect(new Set(home.received)).toEqual(new Set(allowed));
});

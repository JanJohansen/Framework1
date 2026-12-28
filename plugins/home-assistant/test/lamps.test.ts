import { afterEach, describe, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import type { FakeHome, FakeHomeAssistant } from "./fake-home-assistant.ts";
import { deviceIdFor, deviceOfEntity, runPlugin, withDeviceForEachEntity, type RunningPlugin } from "./running-plugin.ts";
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

test("a lamp is ports of its device: its inputs and its values", async () => {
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
    type: ["light@1", "switchable@1", "dimmable-light@1", "device@1"],
    name: "Armchair lamp",
    tags: { room: ["Living room"] },
    owner: "home-assistant",
    online: true,
    inputs: { on: {}, brightness: {} },
    outputs: {
      on: { value: true, ts: 1700000000120 },
      brightness: { value: 50.2, ts: 1700000002500 },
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
  expect((await running.read("device/d1")).tags).toEqual({ room: ["Kitchen"] });
  expect((await running.read("device/d2")).description).toBe("Through Template");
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

  // The order is the same in every lamp, and each has the types that promise its ports.
  const expected: Record<string, [ports: string[], types: string[]]> = {
    simple: [["on"], []],
    dimmable: [["on", "brightness"], ["dimmable-light@1"]],
    white: [["on", "brightness", "colorTemperature"], ["dimmable-light@1", "color-temperature-light@1"]],
    color: [["on", "brightness", "color"], ["dimmable-light@1", "color-light@1"]],
    everything: [["on", "brightness", "colorTemperature", "color"], ["dimmable-light@1", "color-temperature-light@1", "color-light@1"]],
    rgbw: [["on", "brightness", "color"], ["dimmable-light@1", "color-light@1"]],
  };
  for (const [name, [ports, types]] of Object.entries(expected)) {
    const { outputs, inputs } = await running.describePorts(`light.${name}`);
    expect(Object.keys(outputs)).toEqual([...ports, "available"]);
    expect(Object.keys(inputs).sort()).toEqual([...ports].sort());
    expect((await running.readPorts(`light.${name}`)).type).toEqual(["light@1", "switchable@1", ...types, "device@1"]);
  }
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
    on: { value: true },
    brightness: { value: 100 },
    colorTemperature: { value: 2700 },
    color: { value: { red: 255, green: 167, blue: 88 } },
  });
});

test("changes in Home Assistant reach the ports, with the time from there", async () => {
  await start({ entities: { "light.reading_lamp": { state: "off", attributes: { ...dimmable, brightness: null }, changed: 1700000000 } } });
  const on = "on";
  const brightness = "brightness";
  const lamp = await running.followPorts("light.reading_lamp");
  expect(lamp.data?.outputs[on]).toEqual({ value: false, ts: 1700000000000 });
  expect(lamp.data?.outputs[brightness]).toEqual({ value: 0, ts: 1700000000000 });

  home.change("light.reading_lamp", { state: "on", attributes: { brightness: 51 }, changed: 1700000010 });
  await lamp.until((object) => object?.outputs[on]?.value === true);
  expect(lamp.data?.outputs).toMatchObject({ [on]: { ts: 1700000010000 }, [brightness]: { value: 20, ts: 1700000010000 } });

  // Only an attribute has changed, so the lamp has still been on since the time before.
  home.change("light.reading_lamp", { attributes: { brightness: 102 }, updated: 1700000020 });
  await lamp.until((object) => object?.outputs[brightness]?.value === 40);
  expect(lamp.data?.outputs).toMatchObject({ [on]: { value: true, ts: 1700000010000 }, [brightness]: { ts: 1700000020000 } });

  home.change("light.reading_lamp", { state: "off", removedAttributes: ["brightness"], changed: 1700000040 });
  await lamp.until((object) => object?.outputs[on]?.value === false);
  expect(lamp.data?.outputs[brightness]).toEqual({ value: 0, ts: 1700000040000 });
});

test("a lamp that is off has a brightness of 0, and the colours that it had last", async () => {
  const attributes = { supported_color_modes: ["color_temp", "hs"], brightness: 255, color_temp_kelvin: 2700, rgb_color: [255, 167, 88] };
  await start({ entities: { "light.reading_lamp": { state: "on", attributes, changed: 1700000000 } } });
  const lamp = await running.followPorts("light.reading_lamp");
  home.change("light.reading_lamp", { state: "off", attributes: { brightness: null, color_temp_kelvin: null, rgb_color: null }, changed: 1700000010 });
  await lamp.until((object) => object?.outputs.on?.value === false);
  expect(lamp.data?.outputs).toMatchObject({
    brightness: { value: 0, ts: 1700000010000 },
    colorTemperature: { value: 2700, ts: 1700000000000 },
    color: { value: { red: 255, green: 167, blue: 88 }, ts: 1700000000000 },
  });
  // In a colour, Home Assistant has no colour temperature either.
  home.change("light.reading_lamp", { state: "on", attributes: { brightness: 51, rgb_color: [255, 0, 0] }, changed: 1700000020 });
  await lamp.until((object) => object?.outputs.brightness?.value === 20);
  expect(lamp.data?.outputs).toMatchObject({ colorTemperature: { value: 2700, ts: 1700000000000 }, color: { value: { red: 255, green: 0, blue: 0 }, ts: 1700000020000 } });
});

test("a lamp that has been off since the plugin started has no colour temperature, since nobody knows it", async () => {
  await start({ entities: { "light.reading_lamp": { state: "off", attributes: { supported_color_modes: ["color_temp"], color_temp_kelvin: null }, changed: 1700000000 } } });
  const { outputs } = await running.readPorts("light.reading_lamp");
  expect(outputs.brightness?.value).toBe(0);
  expect(outputs.colorTemperature?.value).toBeUndefined();
});

describe("after a restart of the plugin, a lamp that is off", () => {
  const modes = { supported_color_modes: ["color_temp"] };
  const seconds = (ts: number) => ts / 1000;
  const historyNow = async () => (await running.browser.get(`home-assistant/device/${deviceIdFor("light.reading_lamp")}:outputs.colorTemperature`, { history: {} })).entries;

  /** The lamp is on for a while and then turned off, and the plugin is restarted. `meanwhile` is what Home Assistant has recorded. */
  async function restart(meanwhile: (since: number) => FakeHome["past"]) {
    const since = Date.now() - 5000;
    const past: NonNullable<FakeHome["past"]> = {};
    await start({ entities: { "light.reading_lamp": { state: "on", attributes: { ...modes, brightness: 255, color_temp_kelvin: 2700 }, changed: seconds(since) } }, past });
    const lamp = await running.followPorts("light.reading_lamp");
    home.change("light.reading_lamp", { state: "off", attributes: { brightness: null, color_temp_kelvin: null }, changed: seconds(since + 1000) });
    await lamp.until((object) => object?.outputs.on?.value === false);
    const plugin = running.crash();
    // F1 notices after a while that the plugin is gone, and what is recorded in Home Assistant is then from after that.
    let gap: number | undefined;
    await waitUntil(async () => (gap = (await historyNow()).findLast((entry) => "missing" in entry)?.ts) !== undefined);
    Object.assign(past, meanwhile(gap! + 1));
    // Also the last of it is over when the plugin is there again.
    await Bun.sleep(10);
    await plugin.start();
    return { since, lamp };
  }

  test("has the colour temperature that it had last, without a gap", async () => {
    const { since, lamp } = await restart(() => ({}));
    await lamp.until((object) => object?.outputs.colorTemperature?.value === 2700);
    expect(lamp.data?.outputs.colorTemperature?.ts).toBe(since);
    await waitUntil(async () => (await historyNow()).length === 1);
    expect(await historyNow()).toEqual([{ ts: since, value: 2700 }]);
  });

  test("has another if it was changed meanwhile", async () => {
    const { lamp } = await restart((then) => ({
      "light.reading_lamp": [
        { state: "on", attributes: { ...modes, brightness: 255, color_temp_kelvin: 4000 }, changed: seconds(then) },
        { state: "off", attributes: { ...modes, brightness: null, color_temp_kelvin: null }, changed: seconds(then + 1) },
      ],
    }));
    await lamp.until((object) => object?.outputs.colorTemperature?.value === 4000);
    await waitUntil(async () => (await historyNow()).every((entry) => "value" in entry));
    expect((await historyNow()).map((entry) => "value" in entry && entry.value)).toEqual([2700, 4000]);
  });
});

test("after a restart of the plugin, a sensor and a lamp without contact have what F1 recorded last", async () => {
  const since = Date.now() / 1000 - 5;
  const temperature = { device_class: "temperature", state_class: "measurement", unit_of_measurement: "°C" };
  await start({
    entities: {
      "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: since },
      "sensor.outside": { state: "21.5", attributes: temperature, changed: since },
    },
  });
  const [lamp, sensor] = [await running.followPorts("light.reading_lamp"), await running.followPorts("sensor.outside")];
  home.change("sensor.outside", { state: "22", changed: since + 1 });
  await sensor.until((object) => object?.outputs["sensor-outside"]?.value === 22);
  home.change("sensor.outside", { state: "unavailable", changed: since + 2 });
  home.change("light.reading_lamp", { state: "unavailable", changed: since + 2 });
  await lamp.until((object) => object?.outputs.available?.value === false);
  await Bun.sleep(100);
  const plugin = running.crash();
  await Bun.sleep(100);
  await plugin.start();
  await sensor.until((object) => object?.outputs["sensor-outside"]?.value === 22);
  await lamp.until((object) => object?.outputs.brightness?.value === 20 && object.outputs.on?.value === true);
  expect(lamp.data?.outputs.available?.value).toBe(false);
});

test("a change that does not concern the lamp sends nothing", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000000 } } });
  const lamp = browser.subscribe(`home-assistant/device/${deviceOfEntity("light.reading_lamp").device.id}`);
  await lamp.ready;
  const seen: unknown[] = [];
  lamp.onChange((data) => seen.push(data?.outputs.on?.value));
  home.change("light.reading_lamp", { attributes: { effect: "candle" }, updated: 1700000010 });
  home.change("light.reading_lamp", { attributes: { friendly_name: "Armchair" }, updated: 1700000020 });
  home.change("light.reading_lamp", { state: "off", changed: 1700000030 });
  await waitUntil(() => seen.length > 0);
  expect(seen).toEqual([false]);
});

test("the ports of a lamp are described by its types, except what only this lamp can say", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: { supported_color_modes: ["color_temp"], min_color_temp_kelvin: 2202, friendly_name: "Armchair" }, changed: 1700000000 } } });
  const { definition } = await running.readPorts("light.reading_lamp");
  expect(Object.keys(definition?.outputs ?? {})).toEqual(["available"]);
  expect(definition?.inputs).toMatchObject({ colorTemperature: { valueType: { type: "number@1", unit: "K", min: 2202 }, name: "Colour temperature" } });
  expect(Object.keys(definition?.inputs ?? {})).toEqual(["colorTemperature"]);
  expect((await running.describePorts("light.reading_lamp")).inputs.on?.description).toBe("Turns it on or off");
});

test("a new lamp in Home Assistant appears on its device, and a removed one leaves its device", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: dimmable, changed: 1700000000 } } });
  const devices = browser.subscribe({ type: "device@1" }, ["outputs"]);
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
  const newOn = "on";
  await waitUntil(() => devices.data?.[`home-assistant/device/${newLight.device.id}`]?.outputs[newOn]?.value === true);

  home.remove("light.reading_lamp");
  home.remove("switch.new");
  const reading = "on";
  await waitUntil(() => devices.data?.[`home-assistant/device/${lightOnDevice.device.id}`]?.outputs[reading] === undefined);
});

test("the values stay while Home Assistant does not know the lamp", async () => {
  await start({ entities: { "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000000 } } });
  const on = "on";
  const brightness = "brightness";
  const lamp = await running.followPorts("light.reading_lamp");
  home.change("light.reading_lamp", { state: "unknown", removedAttributes: ["brightness"], changed: 1700000010 });
  await Bun.sleep(50);
  expect(lamp.data?.outputs).toMatchObject({ [on]: { value: true, ts: 1700000000000 }, [brightness]: { value: 20, ts: 1700000000000 }, error: { value: [] } });

  home.change("light.reading_lamp", { state: "off", changed: 1700000010.001 });
  await lamp.until((object) => object?.outputs[on]?.value === false);
});

test("unavailable keeps the last value and is explained in error, until contact returns", async () => {
  const entities = {
    "light.reading_lamp": { state: "on", attributes: { ...dimmable, brightness: 51 }, changed: 1700000000 },
    "light.unplugged": { state: "unavailable", attributes: { supported_color_modes: ["brightness"] }, changed: 1700000000 },
  };
  await start({ entities });
  const on = "on";
  const brightness = "brightness";
  const lamp = await running.followPorts("light.reading_lamp");
  const noContact = ["Home Assistant has no contact with it"];
  const unplugged = await running.readPorts("light.unplugged");
  expect(unplugged.outputs.error?.value).toEqual(noContact);
  expect(unplugged.type).toContain("dimmable-light@1");

  home.change("light.reading_lamp", { state: "unavailable", removedAttributes: ["brightness", "supported_color_modes"], changed: 1700000010 });
  await lamp.until((object) => (object?.outputs.error?.value as string[]).length > 0);
  expect(lamp.data?.type).toContain("dimmable-light@1");
  expect(lamp.data?.outputs).toMatchObject({
    [on]: { value: true, ts: 1700000000000 },
    [brightness]: { value: 20, ts: 1700000000000 },
    error: { value: ["Home Assistant has no contact with it"] },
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

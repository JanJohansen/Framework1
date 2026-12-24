import { afterEach, expect, spyOn, test } from "bun:test";
import type { FakeHome } from "./fake-home-assistant.ts";
import { runPlugin, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

let running: RunningPlugin;
afterEach(() => running.stop());

const device = {
  id: "4f1c",
  name: "Hue lamp 1",
  name_by_user: "Reading lamp",
  area_id: "living_room",
  parent_device_id: null,
  disabled_by: null,
  identifiers: [["hue", "00:17:88"]],
  manufacturer: "Signify",
  model: "LCA001",
  sw_version: "1.122.2",
};
const home: FakeHome = {
  entities: {
    "light.reading_lamp": { state: "on", changed: 1700000000 },
    "sensor.alone": { state: "20", changed: 1700000000 },
    "sensor.outlet": { state: "20", changed: 1700000000 },
  },
  registry: [
    { entity_id: "light.reading_lamp", device_id: "4f1c", area_id: null, platform: "hue", entity_category: null },
    { entity_id: "sensor.outlet", device_id: "child", area_id: null, platform: "shelly", entity_category: null },
  ],
  devices: [
    device,
    { id: "strip", name: "Power strip", name_by_user: null, area_id: null, disabled_by: null, identifiers: [], manufacturer: null, model: "", sw_version: null },
    // Home Assistant leaves out what a child device cannot have.
    { id: "child", name: "Outlet 1", name_by_user: null, area_id: null, disabled_by: null, identifiers: [["shelly", "1"]], parent_device_id: "strip" },
    { ...device, id: "off", disabled_by: "user" },
  ],
  areas: [{ area_id: "living_room", name: "Living room" }],
};

test("each device that is not disabled is an object", async () => {
  running = await runPlugin(home);
  expect(await running.read("device/4f1c")).toEqual({
    id: "home-assistant/device/4f1c",
    type: ["home-assistant.device@1"],
    name: "Reading lamp",
    tags: { room: ["Living room"], integration: ["hue"] },
    owner: "home-assistant",
    online: true,
    outputs: {
      manufacturer: { value: "Signify", ts: expect.any(Number) },
      model: { value: "LCA001", ts: expect.any(Number) },
      softwareVersion: { value: "1.122.2", ts: expect.any(Number) },
      error: { value: [], ts: expect.any(Number) },
    },
  });
  expect(await running.read("device/strip")).toMatchObject({ name: "Power strip", outputs: { error: { value: [] } } });
  expect(Object.keys((await running.read("device/strip")).outputs)).toEqual(["error"]);
  const all = Object.keys(await running.browser.get({ type: "home-assistant.device@1" }));
  expect(all.sort()).toEqual(["home-assistant/device/4f1c", "home-assistant/device/child", "home-assistant/device/strip"]);
});

test("an entity without a device makes no object", async () => {
  running = await runPlugin(home);
  // sensor.alone has no device, so only the sensor of a device is an object.
  expect(Object.keys(await running.browser.get({ tags: { domain: "sensor" } }))).toEqual(["home-assistant/sensor.outlet"]);
  expect(Object.keys(await running.browser.get({ owner: "home-assistant" }))).not.toContain("home-assistant/sensor.alone");
});

test("the tag device-id finds everything that belongs to a device, also its child devices", async () => {
  running = await runPlugin(home);
  const belongingTo = async (id: string) => Object.keys(await running.browser.get({ tags: { "device-id": `home-assistant/device/${id}` } }));
  expect(await belongingTo("4f1c")).toEqual(["home-assistant/light.reading_lamp"]);
  expect(await belongingTo("strip")).toEqual(["home-assistant/device/child"]);
  expect(await belongingTo("child")).toEqual(["home-assistant/sensor.outlet"]);
});

test("devices follow when they change in Home Assistant, and only what is different is sent", async () => {
  running = await runPlugin(home);
  const devices = running.browser.subscribe({ type: "home-assistant.device@1" }, ["outputs.softwareVersion"]);
  const lamp = await running.follow("device/4f1c");
  const lampBefore = lamp.data;
  await devices.ready;
  const updated = { ...device, name_by_user: null, sw_version: "2.0", area_id: null };
  running.home.setLists({ devices: [updated, { ...device, id: "new", name_by_user: "New" }] });
  await waitUntil(() => devices.data["home-assistant/device/new"] !== undefined && Object.keys(devices.data).length === 2);
  await lamp.until((object) => object?.name === "Hue lamp 1");
  expect(lamp.data).toMatchObject({ tags: { integration: ["hue"] }, outputs: { softwareVersion: { value: "2.0" }, model: lampBefore!.outputs.model! } });
  expect(lamp.data?.tags?.room).toBeUndefined();

  // The entity of a device that is gone has no device any more, so its object is removed.
  const sensors = running.browser.subscribe({ tags: { domain: "sensor" } });
  await sensors.ready;
  await waitUntil(() => Object.keys(sensors.data ?? {}).length === 0);
});

test("a device says that there is no connection to Home Assistant", async () => {
  const written = spyOn(console, "error").mockImplementation(() => {});
  running = await runPlugin(home);
  const lamp = await running.follow("device/4f1c");
  running.home.goDown();
  await lamp.until((object) => Bun.deepEquals(object?.outputs.error?.value, ["No connection to Home Assistant"]));
  expect(lamp.data?.outputs.model?.value).toBe("LCA001");
  running.home.comeBack();
  await lamp.until((object) => Bun.deepEquals(object?.outputs.error?.value, []));
  written.mockRestore();
});

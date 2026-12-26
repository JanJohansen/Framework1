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

test("the spaces around a name are left out, so that it is sorted where it belongs", async () => {
  running = await runPlugin({ ...home, devices: [{ ...device, name_by_user: " Theater subs " }, { ...device, id: "nameless", name_by_user: " " }], areas: [{ area_id: "living_room", name: " Living room" }] });
  expect(await running.read("device/4f1c")).toMatchObject({ name: "Theater subs", tags: { room: ["Living room"] } });
  expect(await running.read("device/nameless")).toMatchObject({ name: "Hue lamp 1" });
});

test("each device that is not disabled is an object", async () => {
  running = await runPlugin(home);
  expect(await running.read("device/4f1c")).toMatchObject({
    id: "home-assistant/device/4f1c",
    type: ["light@1", "switchable@1", "device@1"],
    name: "Reading lamp",
    tags: { room: ["Living room"] },
    owner: "home-assistant",
    online: true,
    description: "Signify LCA001, software 1.122.2, through Hue",
    outputs: {
      available: { value: true },
      error: { value: [] },
    },
  });
  expect(await running.read("device/strip")).toMatchObject({ name: "Power strip", outputs: { error: { value: [] } } });
  expect(Object.keys((await running.read("device/strip")).outputs)).toEqual(["error"]);
  const all = Object.keys(await running.browser.get({ type: "device@1" }));
  expect(all.sort()).toEqual(["home-assistant/device/4f1c", "home-assistant/device/child", "home-assistant/device/strip"]);
});

test("an entity without a device has no port, and an entity with one is a port of its device", async () => {
  running = await runPlugin(home);
  // sensor.alone has no device, so it is on no device and has no object of its own.
  const owned = Object.keys(await running.browser.get({ owner: "home-assistant" }));
  expect(owned.sort()).toEqual(["home-assistant/connection", "home-assistant/device/4f1c", "home-assistant/device/child", "home-assistant/device/strip"]);
  expect(Object.keys((await running.read("device/4f1c")).outputs)).not.toContain("sensor-alone");
  expect((await running.read("device/child")).outputs["sensor-outlet"]).toEqual({ value: "20", ts: 1700000000000 });
});

test("the tag part-of finds the child devices of a device", async () => {
  running = await runPlugin(home);
  const belongingTo = async (id: string) => Object.keys(await running.browser.get({ tags: { "part-of": `home-assistant/device/${id}` } }));
  expect(await belongingTo("strip")).toEqual(["home-assistant/device/child"]);
  expect(await belongingTo("4f1c")).toEqual([]);
});

test("devices follow when they change in Home Assistant, and only what is different is sent", async () => {
  running = await runPlugin(home);
  const devices = running.browser.subscribe({ type: "device@1" }, ["description"]);
  const lamp = await running.follow("device/4f1c");
  await devices.ready;
  const updated = { ...device, name_by_user: null, sw_version: "2.0", area_id: null };
  running.home.setLists({ devices: [updated, { ...device, id: "new", name_by_user: "New" }] });
  await waitUntil(() => devices.data["home-assistant/device/new"] !== undefined && Object.keys(devices.data).length === 2);
  await lamp.until((object) => object?.name === "Hue lamp 1");
  expect(lamp.data?.description).toBe("Signify LCA001, software 2.0, through Hue");
  expect(lamp.data?.tags?.room).toBeUndefined();

  // The entities of a device that is gone have no device any more, so the device with their ports is removed.
  await waitUntil(() => devices.data["home-assistant/device/child"] === undefined);
});

test("a device says that there is no connection to Home Assistant", async () => {
  const written = spyOn(console, "error").mockImplementation(() => {});
  running = await runPlugin(home);
  const lamp = await running.follow("device/4f1c");
  running.home.goDown();
  await lamp.until((object) => Bun.deepEquals(object?.outputs.error?.value, ["No connection to Home Assistant"]));
  expect(lamp.data?.outputs.available?.value).toBe(false);
  running.home.comeBack();
  await lamp.until((object) => Bun.deepEquals(object?.outputs.error?.value, []));
  expect(lamp.data?.outputs.available?.value).toBe(true);
  written.mockRestore();
});

test("a device is available unless all of its entities are unavailable", async () => {
  running = await runPlugin({ ...home, entities: { ...home.entities, "light.reading_lamp": { state: "unavailable", changed: 1700000000 } } });
  expect((await running.read("device/4f1c")).outputs.available?.value).toBe(false);
});

test("the description says what a device is and where it comes from, without repeating the maker", async () => {
  const described = (id: string, facts: object, platform = "mqtt") => ({ device: { ...device, id, identifiers: [[platform, id]], manufacturer: null, model: null, sw_version: null, ...facts } });
  const all = {
    twice: described("twice", { manufacturer: "Acme", model: "Acme Doorbell" }),
    maker: described("maker", { manufacturer: "Acme", model: "Acmeter 2" }, "matter"),
    nothing: described("nothing", {}, "my_integration"),
    nowhere: { device: { ...device, id: "nowhere", identifiers: [], manufacturer: null, model: null, sw_version: "3" } },
  };
  running = await runPlugin({ ...home, devices: Object.values(all).map(({ device }) => device) });
  const descriptions = await Promise.all(Object.keys(all).map(async (id) => (await running.read(`device/${id}`)).description));
  expect(descriptions).toEqual(["Acme Doorbell, through MQTT", "Acme Acmeter 2, through Matter", "Through My integration", "Software 3"]);
});

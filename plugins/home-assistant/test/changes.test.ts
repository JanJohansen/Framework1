import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import { portName } from "../src/plugin-server/entity-ports.ts";
import type { FakeHome } from "./fake-home-assistant.ts";
import { deviceIdFor, runPlugin, withDeviceForEachEntity, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

let running: RunningPlugin;
let written: Mock<typeof console.error>;

beforeEach(() => {
  // The plugin also says in the console that it has no connection.
  written = spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  await running.stop();
  written.mockRestore();
});

const changed = 1700000000;
const lamp = { state: "on", attributes: { friendly_name: "Reading lamp", supported_color_modes: ["onoff"] }, changed };
const sensor = { state: "20", attributes: { unit_of_measurement: "°C" }, changed };
const noConnection = ["No connection to Home Assistant"];

async function start(madeUp: FakeHome) {
  running = await runPlugin(withDeviceForEachEntity(madeUp));
}

/** An entity on a device of its own, with the integration that the test wants. */
const onDevice = (entity_id: string, device_id: string, platform = "hue") => ({ entity_id, area_id: null, device_id, platform, entity_category: null });
/** A device with its own area, which is the room that the device has. */
const device = (id: string, area_id: string | null = null) => ({ id, name: `Device ${id}`, name_by_user: null, area_id, disabled_by: null, identifiers: [] });
const errorOf = (object: { data?: { outputs: Record<string, { value?: unknown }> } }) => object.data?.outputs.error?.value;

/** What the plugin says on its own object. */
async function followPlugin() {
  const subscription = running.browser.subscribe("plugin/home-assistant:outputs.error.value");
  await subscription.ready;
  return { get error() { return subscription.data; }, until: (error: unknown) => waitUntil(() => Bun.deepEquals(subscription.data, error)) };
}

test("a new name of a room reaches the device in it, and nothing else is sent", async () => {
  running = await runPlugin({
    entities: { "light.reading_lamp": lamp, "sensor.outside": sensor },
    registry: [onDevice("light.reading_lamp", "lamp-device"), onDevice("sensor.outside", "outside-device", "mqtt")],
    devices: [device("lamp-device", "living_room"), device("outside-device")],
    areas: [{ area_id: "living_room", name: "Living room" }],
  });
  const seen: unknown[] = [];
  running.browser.subscribe("home-assistant/device/outside-device").onChange((object) => seen.push(object));
  const lampDevice = await running.follow("device/lamp-device");
  await running.browser.get("home-assistant/device/outside-device");
  seen.length = 0;

  running.home.setLists({ areas: [{ area_id: "living_room", name: "Lounge" }] });
  await lampDevice.until((object) => object?.tags?.room?.[0] === "Lounge");
  running.home.setLists({ registry: [onDevice("light.reading_lamp", "lamp-device", "zha"), onDevice("sensor.outside", "outside-device", "mqtt")] });
  await lampDevice.until((object) => object?.tags?.integration?.[0] === "zha");
  expect(lampDevice.data?.tags).toEqual({ room: ["Lounge"], integration: ["zha"] });
  expect(seen).toEqual([]);
});

test("the lists are read again at most once a second, however much changes", async () => {
  running = await runPlugin({
    entities: { "light.reading_lamp": lamp },
    registry: [onDevice("light.reading_lamp", "lamp-device")],
    devices: [device("lamp-device", "a")],
    areas: [{ area_id: "a", name: "Room 0" }],
  });
  const object = await running.follow("device/lamp-device");
  const reads = () => running.home.received.filter((type) => type === "config/area_registry/list").length;
  const readsBefore = reads();
  for (let number = 1; number <= 50; number++) running.home.setLists({ areas: [{ area_id: "a", name: `Room ${number}` }] });
  await object.until((data) => data?.tags?.room?.[0] === "Room 50");
  // The first of them can come while the lists are being read, and the rest are then read together.
  expect(reads() - readsBefore).toBeLessThanOrEqual(2);
});

test("an entity that gets a new ID is a new port of its device, and the old one is removed", async () => {
  running = await runPlugin({
    entities: { "light.old": lamp },
    registry: [onDevice("light.old", "lamp-device")],
    devices: [device("lamp-device", "hall")],
    areas: [{ area_id: "hall", name: "Hall" }],
  });
  const lampDevice = await running.follow("device/lamp-device");
  running.home.setLists({ registry: [onDevice("light.new", "lamp-device")] });
  running.home.remove("light.old");
  running.home.add("light.new", lamp);
  const newOn = portName("light.new", "on");
  const oldOn = portName("light.old", "on");
  await lampDevice.until((object) => object?.outputs[newOn]?.value === true && object?.outputs[oldOn] === undefined);
  expect(Object.keys(lampDevice.data?.outputs ?? {})).toContain(newOn);
});

test("without a connection, every device keeps its values and says so, and the plugin says why", async () => {
  await start({ entities: { "light.reading_lamp": lamp, "sensor.outside": sensor } });
  const plugin = await followPlugin();
  const [light, outside] = [await running.followPorts("light.reading_lamp"), await running.followPorts("sensor.outside")];
  running.home.goDown();
  await waitUntil(() => Bun.deepEquals([errorOf(light), errorOf(outside)], [noConnection, noConnection]));
  expect(light.data?.outputs[portName("light.reading_lamp", "on")]).toEqual({ value: true, ts: changed * 1000 });
  expect(outside.data?.outputs[portName("sensor.outside")]?.value).toBe(20);
  await plugin.until([`No answer from ${new URL(running.home.address).host}`]);

  // Nothing has changed in Home Assistant, so its times are older than the errors.
  running.home.comeBack();
  await waitUntil(() => Bun.deepEquals([errorOf(light), errorOf(outside)], [[], []]));
  await plugin.until([]);
  expect(light.data?.outputs[portName("light.reading_lamp", "on")]).toEqual({ value: true, ts: changed * 1000 });
  running.home.change("sensor.outside", { state: "21", changed: changed + 10 });
  await outside.until((object) => object?.outputs[portName("sensor.outside")]?.value === 21);
});

test("when Home Assistant restarts, what is missing goes only when it has finished starting", async () => {
  await start({ entities: { "light.reading_lamp": lamp, "light.slow": lamp, "light.gone": lamp } });
  const devices = running.browser.subscribe({ type: "home-assistant.device@1" }, ["outputs"]);
  await devices.ready;
  const deviceNamed = (name: string) => devices.data?.[`home-assistant/device/${deviceIdFor(`light.${name}`)}`];
  const hasOn = (name: string) => deviceNamed(name)?.outputs[portName(`light.${name}`, "on")] !== undefined;
  const errorOfNamed = (name: string) => deviceNamed(name)?.outputs.error?.value;

  running.home.goDown();
  await waitUntil(() => Bun.deepEquals(errorOfNamed("slow"), noConnection));
  running.home.comeBack({ "light.reading_lamp": { ...lamp, changed: changed + 100 } });
  await waitUntil(() => Bun.deepEquals(errorOfNamed("reading_lamp"), []));
  await waitUntil(() => Bun.deepEquals(errorOfNamed("slow"), [`${portName("light.slow", "on")}: Home Assistant has no contact with it`]));
  running.home.add("light.slow", { ...lamp, state: "off", changed: changed + 101 });
  await waitUntil(() => deviceNamed("slow")?.outputs[portName("light.slow", "on")]?.value === false);
  // Home Assistant has not finished starting, so what is missing is still there.
  expect(hasOn("gone")).toBe(true);

  running.home.finishStarting();
  await waitUntil(() => !hasOn("gone"));
  expect(hasOn("reading_lamp")).toBe(true);
  expect(hasOn("slow")).toBe(true);
});

test("what was removed while the connection was lost goes, if Home Assistant has not been restarted", async () => {
  await start({ entities: { "light.reading_lamp": lamp, "light.gone": lamp } });
  const devices = running.browser.subscribe({ type: "home-assistant.device@1" }, ["outputs"]);
  await devices.ready;
  running.home.goDown();
  running.home.remove("light.gone");
  running.home.comeBack();
  const goneOn = `home-assistant/device/${deviceIdFor("light.gone")}`;
  await waitUntil(() => devices.data?.[goneOn]?.outputs[portName("light.gone", "on")] === undefined && devices.data !== undefined);
  expect(devices.data?.[`home-assistant/device/${deviceIdFor("light.reading_lamp")}`]?.outputs[portName("light.reading_lamp", "on")]).toBeDefined();
});

test("an error disappears when it is solved, also if the plugin has been restarted in the meantime", async () => {
  const unplugged = { ...lamp, state: "unavailable" };
  await start({ entities: { "light.reading_lamp": lamp, "light.unplugged": unplugged, "sensor.outside": sensor } });
  const all = [await running.followPorts("light.reading_lamp"), await running.followPorts("light.unplugged"), await running.followPorts("sensor.outside")];
  running.home.goDown();
  // The unplugged lamp also says what it has, so the connection is one of its errors.
  await waitUntil(() => all.every((object) => ((errorOf(object) as string[] | undefined) ?? []).includes(noConnection[0]!)));
  const crashed = running.crash();
  running.home.comeBack();
  await crashed.start();
  // The new process knows nothing about the errors, and the times of Home Assistant are older than they are.
  await waitUntil(() =>
    Bun.deepEquals(all.map(errorOf), [[], [`${portName("light.unplugged", "on")}: Home Assistant has no contact with it`], []]),
  );
});

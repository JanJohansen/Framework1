import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import type { FakeHome } from "./fake-home-assistant.ts";
import { deviceOfEntity, runPlugin, withDeviceForEachEntity, type RunningPlugin } from "./running-plugin.ts";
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

const registered = (entity_id: string, others: object = {}) => ({ entity_id, area_id: null, device_id: `device-${entity_id}`, platform: "hue", entity_category: null, ...others });
const errorOf = (object: { data?: { outputs: Record<string, { value?: unknown }> } }) => object.data?.outputs.error?.value;

/** What the plugin says on its own object. */
async function followPlugin() {
  const subscription = running.browser.subscribe("plugin/home-assistant:outputs.error.value");
  await subscription.ready;
  return { get error() { return subscription.data; }, until: (error: unknown) => waitUntil(() => Bun.deepEquals(subscription.data, error)) };
}

test("a new name of a room reaches everything in it, and nothing else is sent", async () => {
  await start({
    entities: { "light.reading_lamp": lamp, "sensor.outside": sensor },
    registry: [registered("light.reading_lamp", { area_id: "living_room" }), registered("sensor.outside")],
    areas: [{ area_id: "living_room", name: "Living room" }],
  });
  const seen: unknown[] = [];
  const all = running.browser.subscribe({ owner: "home-assistant", type: "home-assistant.entity@1" });
  await all.ready;
  running.browser.subscribe("home-assistant/sensor.outside").onChange((object) => seen.push(object));
  await running.browser.get("home-assistant/sensor.outside");
  seen.length = 0;

  running.home.setLists({ areas: [{ area_id: "living_room", name: "Lounge" }] });
  await waitUntil(() => all.data["home-assistant/light.reading_lamp"]?.tags?.room?.[0] === "Lounge");
  running.home.setLists({ registry: [registered("light.reading_lamp", { platform: "zha" }), registered("sensor.outside")] });
  await waitUntil(() => all.data["home-assistant/light.reading_lamp"]?.tags?.integration?.[0] === "zha");
  expect(all.data["home-assistant/light.reading_lamp"]?.tags).toEqual({
    integration: ["zha"],
    domain: ["light"],
    "device-id": ["home-assistant/device/device-light.reading_lamp"],
  });
  expect(seen).toEqual([]);
});

test("the lists are read again at most once a second, however much changes", async () => {
  await start({ entities: { "light.reading_lamp": lamp }, registry: [registered("light.reading_lamp", { area_id: "a" })] });
  const object = await running.follow("light.reading_lamp");
  const reads = () => running.home.received.filter((type) => type === "config/area_registry/list").length;
  const readsBefore = reads();
  for (let number = 1; number <= 50; number++) running.home.setLists({ areas: [{ area_id: "a", name: `Room ${number}` }] });
  await object.until((data) => data?.tags?.room?.[0] === "Room 50");
  // The first of them can come while the lists are being read, and the rest are then read together.
  expect(reads() - readsBefore).toBeLessThanOrEqual(2);
});

test("an entity that gets a new ID becomes a new object, and the old one is removed", async () => {
  await start({
    entities: { "light.old": lamp },
    registry: [registered("light.old", { area_id: "hall" })],
    areas: [{ area_id: "hall", name: "Hall" }],
  });
  const lamps = running.browser.subscribe({ type: "light@1" }, ["outputs.on"]);
  await lamps.ready;
  running.home.setLists({ registry: [registered("light.new", { area_id: "hall" })], devices: [deviceOfEntity("light.new").device] });
  running.home.remove("light.old");
  running.home.add("light.new", lamp);
  await waitUntil(() => lamps.data["home-assistant/light.new"]?.tags?.room?.[0] === "Hall");
  expect(Object.keys(lamps.data)).toEqual(["home-assistant/light.new"]);
});

test("without a connection, every object keeps its value and says so, and the plugin says why", async () => {
  await start({ entities: { "light.reading_lamp": lamp, "sensor.outside": sensor } });
  const plugin = await followPlugin();
  const [light, outside] = [await running.follow("light.reading_lamp"), await running.follow("sensor.outside")];
  running.home.goDown();
  await waitUntil(() => Bun.deepEquals([errorOf(light), errorOf(outside)], [noConnection, noConnection]));
  expect(light.data).toMatchObject({ online: true, outputs: { on: { value: true, ts: changed * 1000 } } });
  expect(outside.data?.outputs.state?.value).toBe(20);
  await plugin.until([`No answer from ${new URL(running.home.address).host}`]);

  // Nothing has changed in Home Assistant, so its times are older than the errors.
  running.home.comeBack();
  await waitUntil(() => Bun.deepEquals([errorOf(light), errorOf(outside)], [[], []]));
  await plugin.until([]);
  expect(light.data?.outputs.on).toEqual({ value: true, ts: changed * 1000 });
  running.home.change("sensor.outside", { state: "21", changed: changed + 10 });
  await outside.until((object) => object?.outputs.state?.value === 21);
});

test("when Home Assistant restarts, what is missing is removed only when it has finished starting", async () => {
  await start({ entities: { "light.reading_lamp": lamp, "light.slow": lamp, "light.gone": lamp } });
  const lamps = running.browser.subscribe({ type: "light@1" }, ["outputs.on", "outputs.error"]);
  await lamps.ready;
  const names = () => Object.keys(lamps.data).map((id) => id.replace("home-assistant/light.", ""));
  const disappeared: string[][] = [];
  lamps.onChange((data) => Object.keys(data).length < 3 && disappeared.push(names()));
  const errorsOf = (name: string) => lamps.data[`home-assistant/light.${name}`]?.outputs.error?.value;

  running.home.goDown();
  await waitUntil(() => Bun.deepEquals(errorsOf("slow"), noConnection));
  running.home.comeBack({ "light.reading_lamp": { ...lamp, changed: changed + 100 } });
  await waitUntil(() => Bun.deepEquals(errorsOf("reading_lamp"), []));
  await waitUntil(() => Bun.deepEquals(errorsOf("slow"), ["Home Assistant has no contact with it"]));
  running.home.add("light.slow", { ...lamp, state: "off", changed: changed + 101 });
  await waitUntil(() => lamps.data["home-assistant/light.slow"]?.outputs.on?.value === false);
  expect(names().sort()).toEqual(["gone", "reading_lamp", "slow"]);
  expect(disappeared).toEqual([]);

  running.home.finishStarting();
  await waitUntil(() => names().length < 3);
  expect(names().sort()).toEqual(["reading_lamp", "slow"]);
});

test("what was removed while the connection was lost disappears, if Home Assistant has not been restarted", async () => {
  await start({ entities: { "light.reading_lamp": lamp, "light.gone": lamp } });
  const lamps = running.browser.subscribe({ type: "light@1" });
  await lamps.ready;
  running.home.goDown();
  running.home.remove("light.gone");
  running.home.comeBack();
  await waitUntil(() => Object.keys(lamps.data).length === 1);
  expect(Object.keys(lamps.data)).toEqual(["home-assistant/light.reading_lamp"]);
});

test("an error disappears when it is solved, also if the plugin has been restarted in the meantime", async () => {
  const unplugged = { ...lamp, state: "unavailable" };
  await start({ entities: { "light.reading_lamp": lamp, "light.unplugged": unplugged, "sensor.outside": sensor } });
  const all = [await running.follow("light.reading_lamp"), await running.follow("light.unplugged"), await running.follow("sensor.outside")];
  running.home.goDown();
  await waitUntil(() => all.every((object) => Bun.deepEquals(errorOf(object), noConnection)));
  const crashed = running.crash();
  running.home.comeBack();
  await crashed.start();
  // The new process knows nothing about the errors, and the times of Home Assistant are older than they are.
  await waitUntil(() => Bun.deepEquals(all.map(errorOf), [[], ["Home Assistant has no contact with it"], []]));
});

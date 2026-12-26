import { afterEach, expect, test } from "bun:test";
import type { HistoryEntry } from "@f1/sdk";
import type { FakeHome } from "./fake-home-assistant.ts";
import { runPlugin, withDeviceForEachEntity, deviceIdFor, type RunningPlugin } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

// What Home Assistant has recorded from before F1 did, as it ends up in the history of F1.
const hour = 3_600_000;
const day = 24 * hour;
const now = Math.floor(Date.now() / hour) * hour;
const seconds = (ts: number) => ts / 1000;

let running: RunningPlugin;
afterEach(() => running.stop());

/** Runs the plugin until everything has been fetched. */
async function fetchAll(home: FakeHome) {
  running = await runPlugin(withDeviceForEachEntity(home));
  const questions = running.home.historyQuestions;
  await waitUntil(() => questions.length > 0);
  // F1 looks for more each 20 ms, and tells as often how much is left.
  for (let count = 0; count < questions.length; await Bun.sleep(100)) count = questions.length;
  await waitUntil(async () => {
    const { outputs } = (await running.browser.get("f1/history")) as { outputs: Record<string, { value: unknown }> };
    return outputs.toFetch!.value === 0;
  });
}
async function historyOf(entityId: string, output = entityId.replace(".", "-")): Promise<readonly HistoryEntry[]> {
  return (await running.browser.get(`home-assistant/device/${deviceIdFor(entityId)}:outputs.${output}`, { history: { from: now - 1000 * day, to: now, maxEntries: 10_000 } })).entries;
}
const valueAt = (ts: number, value: unknown) => ({ ts, value });

const temperature = { attributes: { device_class: "temperature", state_class: "measurement", unit_of_measurement: "°C" } };

test("a number has every change of the last days, and before that the average of each hour", async () => {
  const early = now - 400 * day;
  await fetchAll({
    entities: { "sensor.inside": { state: "21", ...temperature, changed: seconds(now - 10_000) } },
    past: {
      "sensor.inside": [
        { state: "18", changed: seconds(now - 5 * day) },
        { state: "unavailable", changed: seconds(now - 4 * day) },
        { state: "18", changed: seconds(now - 4 * day + 1000) },
        { state: "19.5", changed: seconds(now - 3 * day) },
      ],
    },
    statistics: {
      "sensor.inside": [
        { start: early, mean: 15, min: 14, max: 17 },
        { start: early + hour, mean: 16, min: 15, max: 17 },
        // The last hours are also there as changes, except the one that has been deleted.
        { start: now - 5 * day - 2 * hour, mean: 17, min: 16, max: 18 },
        { start: now - 5 * day, mean: 1, min: 1, max: 1 },
      ],
    },
  });
  expect(await historyOf("sensor.inside")).toEqual([
    { ts: early, until: early + hour, known: hour, count: 0, average: 15, min: 14, max: 17 },
    { ts: early + hour, until: early + 2 * hour, known: hour, count: 0, average: 16, min: 15, max: 17 },
    // It stays what it was when nothing is said. All that is known of the hour before is its average.
    { ts: early + 2 * hour, until: now - 11 * day, known: 389 * day - 2 * hour, count: 0, average: 16, min: 16, max: 16 },
    valueAt(now - 11 * day, 16),
    expect.objectContaining({ until: now - 5 * day - 2 * hour, average: 16, min: 16, max: 16 }),
    { ts: now - 5 * day - 2 * hour, until: now - 5 * day - hour, known: hour, count: 0, average: 17, min: 16, max: 18 },
    { ts: now - 5 * day - hour, until: now - 5 * day, known: hour, count: 0, average: 17, min: 17, max: 17 },
    valueAt(now - 5 * day, 18),
    valueAt(now - 3 * day, 19.5),
    valueAt(now - 10_000, 21),
  ] as HistoryEntry[]);
});

test("an hour of a meter lies between two readings, and only the new one counts when it has begun again", async () => {
  const early = now - 100 * day;
  await fetchAll({
    entities: { "sensor.energy": { state: "9", attributes: { device_class: "energy", state_class: "total_increasing", unit_of_measurement: "kWh" }, changed: seconds(now - 10_000) } },
    statistics: { "sensor.energy": [100, 104, 3, 5, undefined, 8].map((state, index) => ({ start: early + index * hour, state })) },
  });
  const hours = (await historyOf("sensor.energy")).flatMap((entry) => ("known" in entry ? [[(entry.ts - early) / hour, entry.min, entry.average, entry.max]] : []));
  // The fifth is missing in Home Assistant, so the reading stayed what it was.
  expect(hours.slice(0, 6)).toEqual([[0, 100, 100, 100], [1, 100, 102, 104], [2, 3, 3, 3], [3, 3, 4, 5], [4, 5, 5, 5], [5, 8, 8, 8]]);
});

test("a boolean has only its changes, and nothing from before them", async () => {
  await fetchAll({
    entities: { "binary_sensor.door": { state: "off", attributes: { device_class: "door" }, changed: seconds(now - 10_000) } },
    past: { "binary_sensor.door": [{ state: "off", changed: seconds(now - 5 * day) }, { state: "on", changed: seconds(now - 2 * day) }] },
  });
  expect(await historyOf("binary_sensor.door")).toEqual([valueAt(now - 5 * day, false), valueAt(now - 2 * day, true), valueAt(now - 10_000, false)]);
  expect(running.home.historyQuestions.filter(({ type }) => type === "statistics")).toEqual([]);
});

test("a lamp has its brightness and its colour from the attributes, and keeps the colour while it is off", async () => {
  const modes = { supported_color_modes: ["color_temp"] };
  const t = now - 3 * day;
  await fetchAll({
    entities: { "light.lamp": { state: "off", attributes: modes, changed: seconds(now - 10_000) } },
    past: {
      "light.lamp": [
        { state: "on", attributes: { ...modes, brightness: 255, color_temp_kelvin: 3000 }, changed: seconds(t) },
        { state: "on", attributes: { ...modes, brightness: 51, color_temp_kelvin: 3000 }, changed: seconds(t), updated: seconds(t + 1000) },
        { state: "off", attributes: { ...modes, brightness: null, color_temp_kelvin: null }, changed: seconds(t + 2000) },
        { state: "on", attributes: { ...modes, brightness: 51, color_temp_kelvin: 4000 }, changed: seconds(t + 2 * day) },
      ],
    },
  });
  expect(await historyOf("light.lamp", "on")).toEqual([valueAt(t, true), valueAt(t + 2000, false), valueAt(t + 2 * day, true), valueAt(now - 10_000, false)]);
  expect(await historyOf("light.lamp", "brightness")).toEqual([valueAt(t, 100), valueAt(t + 1000, 20), valueAt(t + 2000, 0), valueAt(t + 2 * day, 20), valueAt(now - 10_000, 0)]);
  expect((await historyOf("light.lamp", "colorTemperature")).slice(0, 2)).toEqual([valueAt(t, 3000), valueAt(t + 2 * day, 4000)]);
});

test("a lamp keeps its colour temperature and its brightness while it cannot be reached, and is dark when it is off", async () => {
  const modes = { supported_color_modes: ["color_temp"] };
  const [t, on] = [now - 3 * day, { ...modes, brightness: 255, color_temp_kelvin: 3000 }];
  await fetchAll({
    entities: { "light.lamp": { state: "off", attributes: modes, changed: seconds(now - 10_000) } },
    past: {
      "light.lamp": [
        { state: "on", attributes: on, changed: seconds(t) },
        { state: "unavailable", changed: seconds(t + hour) },
        { state: "off", attributes: { ...modes, color_temp_kelvin: null }, changed: seconds(t + 2 * hour) },
        { state: "on", attributes: { ...on, color_temp_kelvin: 4000 }, changed: seconds(t + 30 * hour) },
      ],
    },
  });
  // The last is about now, since the lamp has been off for as long as this F1 has run.
  expect((await historyOf("light.lamp", "colorTemperature")).slice(0, 2)).toEqual([valueAt(t, 3000), valueAt(t + 30 * hour, 4000)]);
  expect((await historyOf("light.lamp", "brightness")).slice(0, 3)).toEqual([valueAt(t, 100), valueAt(t + 2 * hour, 0), valueAt(t + 30 * hour, 100)]);
  expect((await historyOf("light.lamp", "on")).slice(0, 3)).toEqual([valueAt(t, true), valueAt(t + 2 * hour, false), valueAt(t + 30 * hour, true)]);
});

test("a boolean, a choice and a text stay what they were while Home Assistant does not say them", async () => {
  const t = now - 3 * day;
  const changes = (first: string, second: string) => [first, "unavailable", first, "unknown", second].map((state, index) => ({ state, changed: seconds(t + index * hour) }));
  await fetchAll({
    entities: {
      "binary_sensor.door": { state: "on", attributes: { device_class: "door" }, changed: seconds(now - 10_000) },
      "sensor.mode": { state: "eco", attributes: { device_class: "enum", options: ["eco", "fast"] }, changed: seconds(now - 10_000) },
    },
    past: { "binary_sensor.door": changes("off", "on"), "sensor.mode": changes("fast", "eco") },
  });
  expect(await historyOf("binary_sensor.door")).toEqual([valueAt(t, false), valueAt(t + 4 * hour, true)]);
  expect((await historyOf("sensor.mode")).slice(0, 2)).toEqual([valueAt(t, "fast"), valueAt(t + 4 * hour, "eco")]);
});

test("a button has each press once, and a restart of Home Assistant is none", async () => {
  const press = (ts: number, event_type: string) => ({ state: new Date(ts).toISOString(), attributes: { event_type, event_types: ["single", "double"] }, changed: seconds(ts) });
  const [first, second] = [now - 3 * day, now - 2 * day];
  await fetchAll({
    entities: { "event.button": { ...press(second, "double") } },
    past: { "event.button": [press(first, "single"), { state: "unavailable", changed: seconds(first + 5000) }, { ...press(first, "single"), changed: seconds(first + 9000) }, press(second, "double")] },
  });
  expect((await historyOf("event.button")).filter((entry) => "value" in entry)).toEqual([valueAt(first, "single"), valueAt(second, "double")]);
  // Before the first that Home Assistant has, F1 does not say that nobody pressed it.
  expect((await historyOf("event.button")).find((entry) => "missing" in entry)).toBeDefined();
});

test("it asks for a little at a time, more when there is little, and only with commands that read", async () => {
  await fetchAll({
    entities: { "binary_sensor.door": { state: "off", attributes: { device_class: "door" }, changed: seconds(now - 10_000) } },
    past: { "binary_sensor.door": [{ state: "on", changed: seconds(now - 5 * day) }] },
  });
  const lengths = running.home.historyQuestions.map(({ from, to }) => (to - from) / hour);
  expect(lengths.slice(0, 4)).toEqual([6, 12, 24, 24]);
  expect(lengths.length).toBeLessThan(15);
  const { historyQuestions } = running.home;
  historyQuestions.forEach(({ from }, index) => expect(from).toBe(historyQuestions[index - 1]?.to ?? from));
  expect(running.home.calls).toEqual([]);
});

test("whether the device can be reached has no history from before, and that is no error", async () => {
  await fetchAll({ entities: { "binary_sensor.door": { state: "off", attributes: { device_class: "door" }, changed: seconds(now - 10_000) } } });
  const { outputs } = (await running.browser.get("f1/history")) as { outputs: Record<string, { value: unknown }> };
  expect(outputs.notFetched!.value).toEqual([]);
});

test("when Home Assistant refuses, F1 says why, and tries again", async () => {
  running = await runPlugin(withDeviceForEachEntity({ entities: { "binary_sensor.door": { state: "off", attributes: { device_class: "door" }, changed: seconds(now - 10_000) } } }));
  running.home.failWith("Database is locked");
  const problems = async () => ((await running.browser.get("f1/history")) as { outputs: Record<string, { value: { reason: string }[] }> }).outputs.notFetched!.value;
  await waitUntil(async () => (await problems()).length > 0);
  expect((await problems())[0]!.reason).toContain("Database is locked");
  running.home.failWith(undefined);
  await waitUntil(async () => (await problems()).length === 0);
});

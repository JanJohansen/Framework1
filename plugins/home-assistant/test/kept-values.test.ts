import { expect, spyOn, test } from "bun:test";
import { createEarlierHistory } from "../src/plugin-server/earlier-history.ts";
import { portName } from "../src/plugin-server/entity-ports.ts";

const minute = 60_000;
const from = Date.now() - 60 * minute;
const attributes = { supported_color_modes: ["color_temp"] };
const off = { state: "off", attributes, changedAt: from, updatedAt: from };

/** What the plugin answers about the colour temperature of a lamp that is off when the time begins. */
async function answerWith(last: { value: unknown } | undefined, rows: object[]) {
  const answer = createEarlierHistory({ command: async () => ({ "light.lamp": rows }), stateOf: () => off, lastKnown: async () => last, rest: 0 });
  const output = portName("light.lamp", "colorTemperature");
  return (await answer({ entityId: "light.lamp", output, address: `home-assistant/device/lamp:outputs.${output}`, asShown: (ports) => ports, period: { from, to: from + 50 * minute } })).entries;
}
const offRow = { s: "off", a: { color_temp_kelvin: null }, lu: from / 1000 };
const onRow = { s: "on", a: { color_temp_kelvin: 4000, brightness: 255 }, lu: (from + minute) / 1000 };

test("a gap that begins while the lamp is off is filled with what it was before", async () => {
  expect(await answerWith({ value: 2700 }, [offRow])).toEqual([{ ts: from, value: 2700 }]);
  expect(await answerWith({ value: 2700 }, [offRow, onRow])).toEqual([{ ts: from, value: 2700 }, { ts: from + minute, value: 4000 }]);
});

test("nothing is made up when it has never been known", async () => {
  expect(await answerWith(undefined, [offRow, onRow])).toEqual([{ ts: from + minute, value: 4000 }]);
});

/** What it answers about a sensor whose time begins without contact, or without anything recorded. */
async function answerAboutSensor(last: { value: unknown } | undefined, rows: object[], hours: object[] = []) {
  const sensor = { state: "25", attributes: { device_class: "temperature", state_class: "measurement", unit_of_measurement: "°C" }, changedAt: from, updatedAt: from };
  const command = async (type: string) => ({ "sensor.outside": type.startsWith("history") ? rows : hours });
  const answer = createEarlierHistory({ command, stateOf: () => sensor, lastKnown: async () => last, rest: 0 });
  const output = portName("sensor.outside");
  return (await answer({ entityId: "sensor.outside", output, address: `home-assistant/device/outside:outputs.${output}`, asShown: (ports) => ports, period: { from, to: from + 50 * minute } })).entries;
}
const lost = { s: "unavailable", lu: from / 1000 };
const back = { s: "22", lu: (from + minute) / 1000 };

test("a gap of a sensor is filled with what it was before, until Home Assistant says another", async () => {
  expect(await answerAboutSensor({ value: 21 }, [lost, back])).toEqual([{ ts: from, value: 21 }, { ts: from + minute, value: 22 }]);
  expect(await answerAboutSensor({ value: 21 }, [])).toEqual([{ ts: from, value: 21 }]);
  expect(await answerAboutSensor(undefined, [lost, back])).toEqual([{ ts: from + minute, value: 22 }]);
});

test("what Home Assistant says about the very beginning counts, and not what was before", async () => {
  expect(await answerAboutSensor({ value: 21 }, [{ ...back, lu: from / 1000 }])).toEqual([{ ts: from, value: 22 }]);
});

test("the pauses follow from how long Home Assistant took to answer", async () => {
  const rested = spyOn(Bun, "sleep").mockImplementation((() => Promise.resolve()) as never);
  const clock = spyOn(performance, "now");
  /** How long it rested in all, when each of six answers took so many milliseconds. */
  const restFor = async (took: number) => {
    rested.mockClear();
    let now = 0;
    clock.mockImplementation(() => now);
    const sensor = { state: "on", attributes: { device_class: "door" }, changedAt: from, updatedAt: from };
    const command = async () => ((now += took), {});
    const answer = createEarlierHistory({ command, stateOf: () => sensor, lastKnown: async () => undefined, rest: 1 });
    for (let index = 0; index < 6; index++) await answer({ entityId: "binary_sensor.door", output: "binary_sensor-door", address: "home-assistant/device/door:outputs.binary_sensor-door", asShown: (ports) => ports, period: { from: from + index, to: from + minute } });
    return rested.mock.calls.reduce((sum, [milliseconds]) => sum + (milliseconds as number), 0);
  };
  try {
    // As long as the answers took, except the last one. Those that take no time need no pauses.
    expect(await restFor(60)).toBe(5 * 60);
    expect(await restFor(0)).toBe(0);
  } finally {
    rested.mockRestore();
    clock.mockRestore();
  }
});

import { expect, test } from "bun:test";
import { createEarlierHistory } from "../src/plugin-server/earlier-history.ts";
import { portName } from "../src/plugin-server/entity-ports.ts";

const minute = 60_000;
const from = Date.now() - 60 * minute;
const attributes = { supported_color_modes: ["color_temp"] };
const off = { state: "off", attributes, changedAt: from, updatedAt: from };

/** What the plugin answers about the colour temperature of a lamp that is off when the time begins. */
async function answerWith(last: { value: unknown } | undefined, rows: object[]) {
  const answer = createEarlierHistory({ command: async () => ({ "light.lamp": rows }), stateOf: () => off, lastKnown: async () => last, pause: 0 });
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

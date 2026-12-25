import { expect, test } from "bun:test";
import type { HistoryEntry } from "@f1/sdk";
import { graphValue, mergedEntries, pathsOf, placesIn, plotsOf, textAt, truePartsOf } from "../src/ui/looks/graph.ts";

// What a graph draws, without a page. The time goes from 0 to 100.
const celsius = { type: "number@1", unit: "°C" };
const at = (ts: number, value: unknown): HistoryEntry => ({ ts, value });
const valueOf = (place: number, valueType: unknown, ...entries: HistoryEntry[]) => graphValue(`value${place + 1}`, place, valueType, entries, 0, 100);

test("numbers with the same unit share a plot, and booleans are in none", () => {
  const values = [valueOf(0, celsius, at(0, 20), at(50, 24)), valueOf(1, { type: "number@1", unit: "W" }, at(0, 100)), valueOf(2, "boolean@1", at(0, true)), valueOf(3, celsius, at(0, 3))];
  expect(plotsOf(values).map(({ unit, values, domain }) => [unit, values.map(({ input }) => input), domain])).toEqual([
    ["°C", ["value1", "value4"], [3, 24]],
    ["W", ["value2"], [90, 110]],
  ]);
  expect(values.map(({ color }) => color)).toEqual([1, 2, 3, 4].map((number) => `var(--f1-series-${number})`));
});

test("a line has steps, and is broken where nothing is known", () => {
  const value = valueOf(0, "number@1", at(0, 1), at(20, 2), { ts: 40, missing: true } as HistoryEntry, at(60, 3));
  expect(pathsOf(value, (x) => x, (y) => y).map(({ line }) => line)).toEqual(["M0,1L20,1L20,2L40,2L40,2", "M60,3L100,3L100,3"]);
  expect([textAt(value, 10), textAt(value, 50), textAt(value, undefined)]).toEqual(["1", "", "3"]);
});

test("where values are compacted, there is an area around the average, and the text says so", () => {
  const value = valueOf(0, celsius, { ts: 0, until: 100, known: 100, average: 20.123, min: 18, max: 22 } as HistoryEntry);
  const [path] = pathsOf(value, (x) => x, (y) => y);
  expect(path!.range).toContain("22");
  expect(textAt(value, 10)).toBe("ø 20.12 °C");
});

test("a boolean is a band where it was true, and is known by its values when nobody has described it", () => {
  const value = valueOf(0, undefined, at(10, true), at(30, false), at(90, true));
  expect(value.isBoolean).toBe(true);
  expect(truePartsOf(value)).toEqual([{ from: 10, to: 30, share: 1 }, { from: 90, to: 100, share: 1 }]);
  expect(textAt(value, 40)).toBe("false");
});

test("the events that lead to the same input are one value, in the order in which they happened", () => {
  expect(mergedEntries([[at(10, true)], [at(5, false), at(20, false)]]).map(({ ts }) => ts)).toEqual([5, 10, 20]);
});

test("when there is little space, the axes go before the lines, and nothing is outside", () => {
  const large = placesIn(360, 200, 2, 1);
  expect([large.hasTimes, large.hasNumbers]).toEqual([true, true]);
  const ends = [...large.plots, ...large.bands].map(({ top, height }) => top + height);
  expect(Math.max(...ends)).toBeLessThanOrEqual(large.bottom);
  expect(ends).toEqual([...ends].sort((first, second) => first - second));
  const small = placesIn(100, 60, 1, 0);
  expect([small.hasTimes, small.hasNumbers]).toEqual([false, false]);
  expect(small.plots[0]!.height).toBeGreaterThan(30);
});

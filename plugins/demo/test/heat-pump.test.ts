import { expect, test } from "bun:test";
import { heatPumpAfter, isRunning, outdoorAt, powerOf, type HeatPumpState } from "../src/plugin-server/heat-pump.ts";

const minute = 60 * 1000;
const settings = { tolerance: 0.5, maximumPower: 2000 };
const start: HeatPumpState = { on: true, mode: "heat", target: 21, indoor: 21, running: false };

/** How it is after each ten minutes of a day. */
function dayOf(state: HeatPumpState): HeatPumpState[] {
  const states: HeatPumpState[] = [];
  for (let ts = 10 * minute; ts <= 24 * 60 * minute; ts += 10 * minute) states.push((state = heatPumpAfter(state, settings, ts, 10 * minute)));
  return states;
}

test("it keeps the house near the wanted temperature for a day, and rests in between", () => {
  const states = dayOf(start);
  for (const { indoor } of states) expect(Math.abs(indoor - 21)).toBeLessThan(1);
  const starts = states.filter(({ running }, index) => running && !states[index - 1]?.running).length;
  expect(starts).toBeGreaterThan(2);
  expect(starts).toBeLessThan(24);
});

test("a house without it becomes as cold as it is outside", () => {
  const last = dayOf({ ...start, on: false }).at(-1)!;
  expect(last.indoor).toBeLessThan(14);
  expect(powerOf(last, settings, 0)).toBe(0);
});

test("it cools too, and only air does neither", () => {
  expect(isRunning({ ...start, indoor: 24, mode: "cool" }, settings, 0)).toBe(true);
  expect(isRunning({ ...start, indoor: 24, mode: "heat" }, settings, 0)).toBe(false);
  expect(isRunning({ ...start, indoor: 18, mode: "fan" }, settings, 0)).toBe(false);
  expect(heatPumpAfter({ ...start, indoor: 24, mode: "cool", running: true }, settings, 0, 10 * minute).indoor).toBeLessThan(24);
});

test("full power is the highest that is set, until it is over", () => {
  const boosted = { ...start, boostUntil: 100, running: true };
  expect(powerOf(boosted, settings, 50)).toBe(2000);
  expect(isRunning({ ...boosted, indoor: 25 }, settings, 50)).toBe(true);
  expect(isRunning({ ...boosted, indoor: 25 }, settings, 150)).toBe(false);
});

test("the nights are colder than the days", () => {
  expect(outdoorAt(3 * 60 * minute)).toBeCloseTo(0);
  expect(outdoorAt(15 * 60 * minute)).toBeCloseTo(8);
});

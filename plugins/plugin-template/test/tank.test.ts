import { expect, test } from "bun:test";
import { isRunning, powerOf, tankAfter, usageAt, type TankState } from "../src/plugin-server/tank.ts";

const minute = 60 * 1000;
const settings = { tolerance: 2, maximumPower: 2000 };
const start: TankState = { on: true, mode: "fill", stirring: 3, target: 60, level: 60, running: false };

/** How it is after each ten minutes of a day. */
function dayOf(state: TankState): TankState[] {
  const states: TankState[] = [];
  for (let ts = 10 * minute; ts <= 24 * 60 * minute; ts += 10 * minute) states.push((state = tankAfter(state, settings, ts, 10 * minute)));
  return states;
}

test("it keeps the tank near the wanted level for a day, and rests in between", () => {
  const states = dayOf(start);
  for (const { level } of states) expect(Math.abs(level - 60)).toBeLessThan(6);
  const starts = states.filter(({ running }, index) => running && !states[index - 1]?.running).length;
  expect(starts).toBeGreaterThan(2);
  expect(starts).toBeLessThan(40);
});

test("a tank without a pump becomes empty, and never less than that", () => {
  const last = dayOf({ ...start, on: false }).at(-1)!;
  expect(last.level).toBe(0);
  expect(powerOf(last, settings, 0)).toBe(0);
});

test("it empties the tank too, and only stirring does neither", () => {
  expect(isRunning({ ...start, level: 70, mode: "empty" }, settings, 0)).toBe(true);
  expect(isRunning({ ...start, level: 70, mode: "fill" }, settings, 0)).toBe(false);
  expect(isRunning({ ...start, level: 40, mode: "stir" }, settings, 0)).toBe(false);
  expect(tankAfter({ ...start, level: 70, mode: "empty", running: true }, settings, 0, 10 * minute).level).toBeLessThan(69);
});

test("full power is the highest that is set, until it is over", () => {
  const boosted = { ...start, boostUntil: 100, running: true };
  expect(powerOf(boosted, settings, 50)).toBe(2000);
  expect(isRunning({ ...boosted, level: 80 }, settings, 50)).toBe(true);
  expect(isRunning({ ...boosted, level: 80 }, settings, 150)).toBe(false);
});

test("less is used at night than in the day", () => {
  expect(usageAt(3 * 60 * minute)).toBeCloseTo(1);
  expect(usageAt(15 * 60 * minute)).toBeCloseTo(6);
});

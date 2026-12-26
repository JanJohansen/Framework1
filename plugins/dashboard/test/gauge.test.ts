import { expect, test } from "bun:test";
import { canBeGauge, shareOf, usualLimits } from "../src/ui/gauge.ts";

// The numbers of a gauge, without a page.
test("the limits are those of the value type, or else a round number above what it is now", () => {
  expect(usualLimits({ type: "number@1", min: 5, max: 30, unit: "°C" }, 21)).toEqual({ min: 5, max: 30 });
  expect(usualLimits({ type: "number@1", unit: "%" }, 3)).toEqual({ min: 0, max: 100 });
  expect(usualLimits({ type: "number@1", unit: "°C" }, 21.5)).toEqual({ min: 0, max: 50 });
  expect(usualLimits({ type: "number@1", unit: "W" }, 1400)).toEqual({ min: 0, max: 5000 });
  expect(usualLimits("number@1", -4)).toEqual({ min: -10, max: 10 });
  expect(usualLimits("number@1", undefined)).toEqual({ min: 0, max: 100 });
  // One limit is kept, and the other one is still above it.
  expect(usualLimits({ type: "number@1", min: 200 }, 210)).toEqual({ min: 200, max: 500 });
});

test("a value outside the limits fills all or nothing", () => {
  expect([-5, 0, 25, 100, 140].map((value) => shareOf(value, { min: 0, max: 100 }))).toEqual([0, 0, 0.25, 1, 1]);
});

test("only a number can be a gauge, and a moment is none", () => {
  expect(["number@1", { type: "number@1", unit: "W" }, "duration@1", "date-time@1", "boolean@1", undefined].map(canBeGauge)).toEqual([true, true, true, false, false, false]);
});

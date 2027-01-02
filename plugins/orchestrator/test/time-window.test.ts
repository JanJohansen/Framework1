import { expect, test } from "bun:test";
import { endingAt, moved, showing, ticksIn, zoomed } from "../src/ui/time-window.ts";

const window = { from: 100_000, to: 200_000 };

test("zooming keeps the place of the mouse where it is", () => {
  expect(zoomed(window, 0.5, 0)).toEqual({ from: 100_000, to: 150_000 });
  expect(zoomed(window, 0.5, 1)).toEqual({ from: 150_000, to: 200_000 });
  expect(zoomed(window, 2)).toEqual({ from: 50_000, to: 250_000 });
  const smallest = zoomed(window, 0.000001);
  expect(smallest.to - smallest.from).toBe(1000);
});

test("the period moves, and is brought to a moment only when that is not seen", () => {
  expect(moved(window, -0.5)).toEqual({ from: 50_000, to: 150_000 });
  expect(endingAt(window, 500_000)).toEqual({ from: 405_000, to: 505_000 });
  expect(showing(window, 150_000)).toBe(window);
  expect(showing(window, 500_000)).toEqual({ from: 450_000, to: 550_000 });
});

test("the marks are at whole times, and never too many", () => {
  expect(ticksIn(window, 10)).toEqual([100_000, 110_000, 120_000, 130_000, 140_000, 150_000, 160_000, 170_000, 180_000, 190_000, 200_000]);
  const day = ticksIn({ from: new Date(2026, 11, 30, 0, 30).getTime(), to: new Date(2026, 11, 30, 23, 0).getTime() }, 10);
  expect(day.map((tick) => new Date(tick).getHours())).toEqual([3, 6, 9, 12, 15, 18, 21]);
});

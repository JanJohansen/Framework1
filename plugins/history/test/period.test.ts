import { expect, test } from "bun:test";
import { lastText, marked, moved, rangeOf, zoomed } from "../src/ui/period.ts";

const minute = 60_000;
const hour = 60 * minute;
const now = 1_000_000 * hour;

test("what is marked is what is seen, and very little becomes ten seconds around it", () => {
  expect(marked(now - 5 * hour, now - 4 * hour, now)).toEqual({ length: hour, to: now - 4 * hour });
  expect(marked(now - hour, now - hour + 2000, now)).toEqual({ length: 10_000, to: now - hour + 6000 });
  // One that reaches now goes on following it.
  expect(marked(now - hour, now, now)).toEqual({ length: hour });
});

test("zooming keeps what is pointed at in its place", () => {
  const period = { length: 4 * hour, to: now - 10 * hour };
  const { from, to } = rangeOf(period, now);
  const around = from + hour;
  const closer = rangeOf(zoomed(period, 0.5, around, now), now);
  expect(closer.to - closer.from).toBe(2 * hour);
  expect((around - closer.from) / (closer.to - closer.from)).toBeCloseTo(0.25);
  expect(zoomed(zoomed(period, 0.5, around, now), 2, around, now)).toEqual({ length: to - from, to });
  expect(zoomed({ length: hour }, 2, now, now)).toEqual({ length: 2 * hour });
});

test("moving goes back, and forward until now", () => {
  const before = moved({ length: hour }, -1, now);
  expect(before).toEqual({ length: hour, to: now - hour });
  expect(moved(before, 0.5, now)).toEqual({ length: hour, to: now - hour / 2 });
  expect(moved(before, 1, now)).toEqual({ length: hour });
});

test("the length of a period is said in words", () => {
  expect([hour, 24 * hour, 7 * 24 * hour].map(lastText)).toEqual(["the last hour", "the last day", "the last week"]);
  expect(lastText(5 * hour)).toStartWith("the last 5 h");
});

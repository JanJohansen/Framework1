import { expect, test } from "bun:test";
import { isUnderWay as isUnderWayAt, progressOf, type LampReport, type Wish } from "../src/ui/lamp-request.ts";

/** Whether a request from the time 1000 is still under way a moment later. */
function isUnderWay({ errorBefore, ...wish }: Wish & { errorBefore?: number }, report: LampReport, now = 1100) {
  return isUnderWayAt({ ...wish, errorBefore, askedAt: 1000 }, report, now);
}

const reported = (on?: boolean) => ({ on: { value: on } });

test("a request is under way until the lamp reports what was asked for", () => {
  expect(isUnderWay({ on: true }, reported(false))).toBe(true);
  expect(isUnderWay({ on: true }, reported(undefined))).toBe(true);
  expect(isUnderWay({ on: true }, {})).toBe(true);
  expect(isUnderWay({ on: true }, reported(true))).toBe(false);
  expect(isUnderWay({ on: false }, reported(true))).toBe(true);
  expect(isUnderWay({ on: false }, reported(false))).toBe(false);
});

test("a request is not under way any more when the lamp gets an error", () => {
  const refused = { value: ["on: Too hot"], ts: 5 };
  expect(isUnderWay({ on: true, errorBefore: 1 }, { ...reported(false), error: { value: [], ts: 1 } })).toBe(true);
  expect(isUnderWay({ on: true, errorBefore: 1 }, { ...reported(false), error: refused })).toBe(false);
  // It was there already, so it is not about this request.
  expect(isUnderWay({ on: true, errorBefore: 5 }, { ...reported(false), error: refused })).toBe(true);
  // The same text again is a new error.
  expect(isUnderWay({ on: true, errorBefore: 5 }, { ...reported(false), error: { ...refused, ts: 6 } })).toBe(false);
  // The earlier error has been solved.
  expect(isUnderWay({ on: true, errorBefore: 5 }, { ...reported(false), error: { value: [], ts: 6 } })).toBe(true);
});

test("a lamp has the brightness that was asked for when it is as close as it can come", () => {
  const at = (brightness: number | undefined, on = true) => ({ on: { value: on }, brightness: { value: brightness } });
  expect(isUnderWay({ brightness: 40 }, at(80))).toBe(true);
  expect(isUnderWay({ brightness: 40 }, at(undefined, false))).toBe(true);
  // Some lamps keep saying how bright they were.
  expect(isUnderWay({ brightness: 40 }, at(40, false))).toBe(true);
  expect(isUnderWay({ brightness: 40 }, at(39.6))).toBe(false);
  expect(isUnderWay({ brightness: 0 }, at(40))).toBe(true);
  expect(isUnderWay({ brightness: 0 }, at(undefined, false))).toBe(false);
});

test("after 10 seconds, the page does not wait any longer", () => {
  expect(isUnderWay({ on: true }, reported(false), 10_999)).toBe(true);
  expect(isUnderWay({ on: true }, reported(false), 11_000)).toBe(false);
});

test("the text says what is under way", () => {
  expect(progressOf({ brightness: 40 })).toBe("Changing to 40 % …");
  expect(progressOf({ brightness: 0 })).toBe("Turning off …");
  expect(progressOf({ on: true })).toBe("Turning on …");
  expect(progressOf({ on: false })).toBe("Turning off …");
});

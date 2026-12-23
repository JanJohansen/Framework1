import { expect, test } from "bun:test";
import { isUnderWay, progressOf } from "../src/lamp-request.ts";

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

test("the text says what is under way", () => {
  expect(progressOf({ on: true })).toBe("Turning on …");
  expect(progressOf({ on: false })).toBe("Turning off …");
});

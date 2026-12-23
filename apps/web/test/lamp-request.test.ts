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

test("the text says what is under way", () => {
  expect(progressOf({ on: true })).toBe("Turning on …");
  expect(progressOf({ on: false })).toBe("Turning off …");
});

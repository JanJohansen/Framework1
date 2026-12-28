import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { throttle } from "../src/ui/throttle.ts";

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

test("many requests in a short time run the update once, after the wait", () => {
  let runs = 0;
  const update = throttle(() => runs++, 20);
  for (let number = 0; number < 1000; number++) update.request();
  expect(runs).toBe(0);
  jest.advanceTimersByTime(20);
  expect(runs).toBe(1);
  update.request();
  jest.advanceTimersByTime(20);
  expect(runs).toBe(2);
});

test("a cancelled request does not run, and cancelling twice is harmless", () => {
  let runs = 0;
  const update = throttle(() => runs++, 20);
  update.request();
  update.cancel();
  update.cancel();
  jest.advanceTimersByTime(20);
  expect(runs).toBe(0);
});

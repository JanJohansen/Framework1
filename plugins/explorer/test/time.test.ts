import { expect, test } from "bun:test";
import { since } from "../src/ui/time.ts";

const now = Date.UTC(2026, 0, 10, 12);
const [second, minute, hour, day] = [1000, 60_000, 3_600_000, 86_400_000];

test("the time since something is in the largest unit that fits, rounded down", () => {
  expect(since(now - 59 * second, now)).toBe("just now");
  expect(since(now - 1 * minute, now)).toBe("1 min ago");
  expect(since(now - 59.9 * minute, now)).toBe("59 min ago");
  expect(since(now - 1 * hour, now)).toBe("1 h ago");
  expect(since(now - 47 * hour, now)).toBe("47 h ago");
  expect(since(now - 2 * day, now)).toBe("2 days ago");
  expect(since(now - 400 * day, now)).toBe("400 days ago");
});

test("a time ahead of the clock of the browser is now, since clocks differ a little", () => {
  expect(since(now + 5 * minute, now)).toBe("just now");
});

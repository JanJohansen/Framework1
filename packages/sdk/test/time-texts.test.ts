import { expect, test } from "bun:test";
import { clockFrom, clockText, dayText, midnightsIn, momentText, periodText, tickText } from "../src/index.ts";

const at = (...parts: [number, number, number, number?, number?, number?]) => new Date(...parts).getTime();

test("a moment is the year, the month and the day, and then the time in 24 hours", () => {
  const time = at(2026, 2, 5, 14, 5, 9);
  expect([dayText(time), clockText(time), clockText(time, "minutes"), momentText(time), momentText(time, "minutes")]).toEqual(["2026-03-05", "14:05:09", "14:05", "2026-03-05 14:05:09", "2026-03-05 14:05"]);
  expect([clockText(time + 7, "milliseconds"), momentText(time + 120, "milliseconds")]).toEqual(["14:05:09.007", "2026-03-05 14:05:09.120"]);
  // Not 24:00, which some browsers write.
  expect(momentText(at(2026, 0, 1), "minutes")).toBe("2026-01-01 00:00");
});

test("a period has its day once when it is the same, and the seconds when it is short", () => {
  expect(periodText(at(2026, 11, 26, 14, 5), at(2026, 11, 26, 15, 5))).toBe("2026-12-26 14:05 – 15:05");
  expect(periodText(at(2026, 11, 25, 14, 5), at(2026, 11, 26, 14, 5))).toBe("2026-12-25 14:05 – 2026-12-26 14:05");
  expect(periodText(at(2026, 11, 26, 14, 5, 1), at(2026, 11, 26, 14, 5, 40))).toBe("2026-12-26 14:05:01 – 14:05:40");
});

test("a mark on the axis says the time, the day at midnight, and the year at new year", () => {
  const tick = (...parts: Parameters<typeof at>) => tickText(new Date(at(...parts)));
  expect([tick(2026, 11, 24, 18, 30), tick(2026, 11, 24, 0, 0, 10), tick(2026, 11, 24), tick(2027, 0, 1)]).toEqual(["18:30", "00:00:10", "12-24", "2027"]);
});

test("a time that is written is understood in the usual ways, and always in 24 hours", () => {
  expect(["08:05", "8:05", "0805", " 805 ", "22.30", "23:59:58"].map(clockFrom)).toEqual(["08:05", "08:05", "08:05", "08:05", "22:30", "23:59:58"]);
  expect(["", "8", "24:00", "12:60", "8:05 PM", "later"].map(clockFrom)).toEqual(Array(6).fill(undefined));
});

test("each new day inside a period is found, also when the clocks change", () => {
  const days = (from: number, to: number, most = 31) => midnightsIn(from, to, most).map((time) => momentText(time, "minutes"));
  expect(days(at(2026, 11, 25, 14), at(2026, 11, 27, 14))).toEqual(["2026-12-26 00:00", "2026-12-27 00:00"]);
  // The ends have a frame already.
  expect(days(at(2026, 11, 25), at(2026, 11, 26))).toEqual([]);
  // In Denmark, one of these days has 23 hours and one has 25.
  for (const [month, day] of [[2, 28], [9, 24]] as const) expect(days(at(2026, month, day, 12), at(2026, month, day + 3, 12)).every((text) => text.endsWith("00:00"))).toBe(true);
});

test("there are no lines for the days when they would be too many", () => {
  const month = [at(2026, 11, 1, 12), at(2026, 11, 31, 12)] as const;
  expect([midnightsIn(...month, 30).length, midnightsIn(...month, 29).length, midnightsIn(at(1900, 0, 1), at(2026, 0, 1), 50).length]).toEqual([30, 0, 0]);
});

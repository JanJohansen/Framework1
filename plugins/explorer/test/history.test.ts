import { expect, test } from "bun:test";
import type { CompactedEntry, HistoryEntry } from "@f1/sdk";
import { coloursOf, decimalsOf, durationText, earlierThan, fittingPolicy, lookOf, happeningsOf, keptText, laterThan, linesOf, numberText, periodOf, pictureOf, rangeOf, rowsOf, spansOf, statisticsOf, stepsOf, tickText, timesOf, unknownIn, type Span } from "../src/ui/history.ts";

const hour = 3_600_000;
const day = 24 * hour;
const now = 1_000 * day;

const compacted = (ts: number, until: number, others: Partial<CompactedEntry>): CompactedEntry => ({ ts, until, known: until - ts, count: 1, ...others });

test("a period ends now, or where one has gone back to", () => {
  expect(periodOf({ port: "on", range: "day" }, now)).toEqual({ from: now - day, to: now });
  expect(periodOf({ port: "on", range: "hour", to: now - 5 * hour }, now)).toEqual({ from: now - 6 * hour, to: now - 5 * hour });
});

test("the arrows move by a whole period, and going forward ends at now, which is followed", () => {
  const today = { port: "on", range: "day" } as const;
  const yesterday = earlierThan(today, now);
  expect(yesterday).toEqual({ ...today, to: now - day });
  expect(earlierThan(yesterday, now)).toEqual({ ...today, to: now - 2 * day });
  expect(laterThan({ ...today, to: now - 2 * day }, now)).toEqual({ ...today, to: now - day });
  expect(laterThan(yesterday, now)).toEqual(today);
  // Some time has passed since the arrow was used.
  expect(laterThan({ ...today, to: now - 0.9 * day }, now)).toEqual(today);
});

test("a value lasts until the next entry, and the last one until the end", () => {
  const entries: HistoryEntry[] = [{ ts: 0, value: 1 }, { ts: 40, value: 2 }, { ts: 60, missing: true }, { ts: 80, value: 3 }];
  expect(spansOf(entries, 20, 100)).toEqual([
    { from: 20, to: 40, value: 1 },
    { from: 40, to: 60, value: 2 },
    { from: 80, to: 100, value: 3 },
  ]);
});

test("a compacted entry lasts as long as it says, and what is after it is not known", () => {
  const entry = compacted(0, 50, { average: 2, min: 1, max: 3 });
  expect(spansOf([entry, { ts: 70, value: 4 }], 0, 100)).toEqual([
    { from: 0, to: 50, compacted: entry },
    { from: 70, to: 100, value: 4 },
  ]);
});

test("what is between the known parts is unknown, also before the first and after the last", () => {
  const spans: Span[] = [{ from: 20, to: 40, value: 1 }, { from: 40, to: 60, value: 2 }, { from: 80, to: 90, value: 3 }];
  expect(unknownIn(spans, 0, 100)).toEqual([{ from: 0, to: 20 }, { from: 60, to: 80 }, { from: 90, to: 100 }]);
  expect(unknownIn([], 0, 100)).toEqual([{ from: 0, to: 100 }]);
});

test("a line is broken where nothing is known", () => {
  const spans: Span[] = [{ from: 0, to: 20, value: 1 }, { from: 20, to: 40, value: 2 }, { from: 60, to: 80, value: 3 }];
  expect(linesOf(spans).map((line) => line.length)).toEqual([2, 1]);
});

test("numbers have a lowest, a highest, and an average that counts how long each lasted", () => {
  const spans = spansOf([{ ts: 0, value: 10 }, { ts: 30, value: 20 }, compacted(40, 80, { average: 30, min: 5, max: 90 })], 0, 80);
  expect(statisticsOf(spans)).toEqual({ min: 5, average: (10 * 30 + 20 * 10 + 30 * 40) / 80, max: 90 });
  expect(statisticsOf([])).toBeUndefined();
});

test("what only partly is in the period counts with that part", () => {
  const spans = spansOf([compacted(0, 100, { durations: [{ value: true, duration: 25 }, { value: false, duration: 75 }] })], 50, 100);
  expect(timesOf(spans)).toEqual([{ value: true, duration: 12.5 }, { value: false, duration: 37.5 }]);
});

test("it is counted how long each value lasted", () => {
  const spans = spansOf([{ ts: 0, value: "eco" }, { ts: 10, value: "quick" }, { ts: 30, value: "eco" }, compacted(40, 60, { durations: [{ value: "quick", duration: 20 }] })], 0, 60);
  expect(timesOf(spans)).toEqual([{ value: "eco", duration: 20 }, { value: "quick", duration: 40 }]);
});

test("a colour belongs to a choice, whichever choices the period has", () => {
  const choices = ["off", "eco", "quick"];
  expect(coloursOf(choices, ["quick"]).get("quick")).toBe(coloursOf(choices, ["off", "quick"]).get("quick")!);
  // On is seen, and off is the quiet one.
  const [on, off] = [coloursOf([], [true, false]).get(true), coloursOf([], [true, false]).get(false)];
  expect(on).toBe("var(--f1-state)");
  expect(off).not.toBe(on);
});

test("with more choices than colours, those that happened have the colours, and what is left shares one", () => {
  const choices = Array.from({ length: 30 }, (_, index) => `choice ${index}`);
  const colours = coloursOf(choices, ["choice 29", "choice 3"]);
  expect(colours.get("choice 3")).not.toBe(colours.get("choice 29"));
  const all = coloursOf(choices, choices);
  expect(new Set(all.values()).size).toBe(9);
  expect(all.get("choice 28")).toBe(all.get("choice 29"));
});

test("the entries say whether they are a graph, a band or a list", () => {
  const event = { isEvent: true, valueType: { type: "enum@1", choices: [] } };
  const state = (valueType: unknown) => ({ isEvent: false, valueType });
  expect(lookOf(event, [])).toBe("list");
  expect(lookOf(state({ type: "number@1", unit: "%" }), [])).toBe("graph");
  expect(lookOf(state("boolean@1"), [])).toBe("band");
  expect(lookOf(state({ type: "enum@1", choices: [] }), [])).toBe("band");
  expect(lookOf(state("string@1"), [{ ts: 1, value: "Hello" }])).toBe("list");
  // Nothing describes it, as when the object is gone or the type of the value is one of a plugin.
  expect(lookOf(state(undefined), [{ ts: 1, missing: true }, { ts: 2, value: 4 }])).toBe("graph");
  expect(lookOf(state("acme.level@1"), [compacted(0, 1, { durations: [] })])).toBe("band");
});

test("how long something lasted is written with its two largest parts", () => {
  expect(durationText(400)).toBe("under 1 s");
  expect(durationText(42_000)).toBe("42 s");
  expect(durationText(5 * 60_000 + 3_000)).toBe("5 min 3 s");
  expect(durationText(2 * hour)).toBe("2 h");
  expect(durationText(26 * hour + 10 * 60_000)).toBe("1 day 2 h");
  expect(durationText(3 * day)).toBe("3 days");
  // Not "1 h 60 min".
  expect(durationText(2 * hour - 1)).toBe("2 h");
});

test("a mark on the axis says the time, the day at midnight, and the year at new year", () => {
  const at = (...parts: [number, number, number, number?, number?]) => tickText(new Date(...parts), "en-GB");
  expect(at(2026, 11, 24, 10, 30)).toBe("10:30");
  expect(at(2026, 11, 24)).toBe("24 Dec");
  expect(at(2027, 0, 1)).toBe("2027");
});

test("a number is written with as many decimals as those it is between, and an average with one more", () => {
  expect(decimalsOf([21.5, 23])).toBe(1);
  expect(decimalsOf([1, 40])).toBe(0);
  // Such as what a computer makes of 0.1 + 0.2.
  expect(decimalsOf([0.30000000000000004])).toBe(1);
  expect(numberText(21.456, 2)).toBe("21.46");
  expect(numberText(21, 2)).toBe("21");
});

test("the table has the latest first, and says when nothing was known", () => {
  const spans: Span[] = [{ from: 0, to: 20, value: 1 }, { from: 40, to: 60, value: 2 }];
  expect(rowsOf(spans, unknownIn(spans, 0, 60))).toEqual([spans[1]!, { from: 20, to: 40 }, spans[0]!]);
});

test("events are listed with the latest first, with those that were compacted as a count, and with when nobody could hear them", () => {
  const several = compacted(10, 20, { count: 7 });
  const entries: HistoryEntry[] = [several, { ts: 30, value: "single" }, { ts: 40, missing: true, until: 50 }, { ts: 60, value: "double" }, { ts: 70, missing: true }];
  expect(happeningsOf(entries, 5, 100)).toEqual([
    { from: 70, to: 100 },
    { from: 60, to: 60, value: "double" },
    { from: 40, to: 50 },
    { from: 30, to: 30, value: "single" },
    { from: 10, to: 20, compacted: several },
  ]);
  expect(happeningsOf(entries, 35, 65).map(({ from }) => from)).toEqual([60, 40]);
});

test("the line of a graph has a step at each change, and the lowest and highest are an area around it", () => {
  const spans: Span[] = [{ from: 0, to: 10, value: 1 }, { from: 10, to: 30, value: 5 }];
  const same = (value: number) => value;
  expect(stepsOf(spans, ({ average }) => average, same, same)).toBe("M0 1H10V5H30");
  const varied: Span[] = [{ from: 0, to: 10, compacted: compacted(0, 10, { average: 2, min: 1, max: 3 }) }, { from: 10, to: 20, value: 4 }];
  expect(rangeOf(varied, same, same)).toBe("M0 3H10V4H20V4H10V1H0Z");
});

test("it is said how long a policy keeps entries, and how few are left", () => {
  expect(keptText({ everyEntry: 30, eachHour: 365, eachDay: 1825 })).toBe("Every entry is kept for 30 days, then one for each hour until 1 year, and then one for each day until 5 years");
  expect(keptText({ everyEntry: 365, eachHour: 0, eachDay: 1825 })).toBe("Every entry is kept for 1 year, and then one for each day until 5 years");
  expect(keptText({ everyEntry: 30, eachHour: 0, eachDay: 0 })).toBe("Every entry is kept for 30 days");
  // An age that is not higher than the one before it means nothing.
  expect(keptText({ everyEntry: 1, eachHour: 400, eachDay: 400 })).toBe("Every entry is kept for 1 day, and then one for each hour until 400 days");
});

test("the policy that fits is the one that the plugin suggests, or otherwise the one for what the output is", () => {
  expect(fittingPolicy("log", "graph")).toBe("log");
  expect(fittingPolicy(undefined, "graph")).toBe("measurement");
  expect(fittingPolicy(undefined, "band")).toBe("on-off");
  expect(fittingPolicy(undefined, "list")).toBe("log");
});

test("a picture has something to show, unless nothing is known or there is only a new value that is not recorded", () => {
  const port = { isEvent: false, valueType: "number@1" };
  const shown = (entries: HistoryEntry[], recording = "measurement") => ({ from: 0, to: 100, history: { from: 0, to: 100, entries, recording } });
  expect(pictureOf(port, undefined)).toEqual({ look: "graph", isEvent: false, spans: [], rows: [], hasContent: false });
  expect(pictureOf(port, shown([])).hasContent).toBe(false);
  expect(pictureOf(port, shown([{ ts: 99, value: 5 }])).hasContent).toBe(true);
  expect(pictureOf(port, shown([{ ts: 99, value: 5 }], "off")).hasContent).toBe(false);
  expect(pictureOf(port, shown([{ ts: 50, value: 5 }], "off")).hasContent).toBe(true);
  const event = pictureOf({ isEvent: false }, { from: 0, to: 100, history: { from: 0, to: 100, entries: [{ ts: 99, value: null }], recording: "off", portType: "event" } });
  expect(event).toMatchObject({ look: "list", isEvent: true, spans: [], hasContent: true });
});

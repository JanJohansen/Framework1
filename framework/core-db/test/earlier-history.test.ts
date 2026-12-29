import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HistoryEntry, HistoryRequest } from "@f1/protocol";
import type { HistoryForm } from "../src/history/compacting.ts";
import { openHistoryStorage, type HistoryStorage, type PolicyAges } from "../src/history/storage.ts";

// What F1 does not know of an output, and what others tell about it afterwards.
const hour = 3_600_000;
const day = 24 * hour;
/** Midnight where the tests run. What is recorded by F1 itself begins here. */
const start = new Date(2026, 2, 2).getTime();
const temperature = "hue/sensor:outputs.temperature";
const on = "hue/lamp:outputs.on";
const pressed = "hue/button:outputs.pressed";
const ages: PolicyAges = { everyEntry: 30, eachHour: 365, eachDay: 1825 };

let storage: HistoryStorage;
beforeEach(() => {
  storage = openHistoryStorage(undefined, start);
});
afterEach(() => storage.close(start));

function record(address: string, form: HistoryForm, itsAges = ages) {
  storage.save([{ op: "record", address, form, ages: itsAges }]);
}
function measured(address: string, ...values: [after: number, value: unknown][]) {
  storage.save(values.map(([after, value]) => ({ op: "state", address, ts: start + after, value, now: start + after })));
}
function heard(op: "known" | "unknown", address: string, after: number) {
  storage.save([{ op, address, ts: start + after }]);
}
function pressedAt(after: number, data = "short") {
  storage.save([{ op: "event", address: pressed, ts: start + after, data }]);
}

/** The same with other times: those here are after `start`. */
function shifted<Entry extends object>(entry: Entry, by: number): Entry {
  return Object.fromEntries(Object.entries(entry).map(([field, value]) => [field, ["ts", "until", "from", "to"].includes(field) ? value + by : value])) as Entry;
}
/** What nothing is known of at that time, up to it. */
const missing = (now: number, address?: string) =>
  storage
    .missing([temperature, on, pressed], start + now, start + now)
    .filter((period) => address === undefined || period.address === address)
    .map(({ from, to }) => [from - start, to - start]);
const fill = (address: string, from: number, to: number, entries: HistoryEntry[]) => storage.fill(address, { from: start + from, to: start + to, entries: entries.map((entry) => shifted(entry, start)) });
const read = (address: string, request: HistoryRequest = {}, now = 40 * day) => storage.read(address, request, start + now).entries.map((entry) => shifted(entry, -start));
const average = (ts: number, average = 20, min = average - 1, max = average + 1) => ({ ts, until: ts + hour, known: hour, count: 0, average, min, max });
function compact(now: number) {
  while (storage.compactNext(start + now));
}

test("nothing is known before the first entry, as far back as the policy keeps it, nor in a gap that has ended", () => {
  record(temperature, "number");
  measured(temperature, [0, 20], [hour, undefined], [2 * hour, 21], [3 * hour, undefined]);
  expect(missing(4 * hour)).toEqual([[4 * hour - 1825 * day, 0], [hour, 2 * hour]]);
});

test("a gap that ends later than the time that is asked about has to wait", () => {
  record(temperature, "number");
  measured(temperature, [0, 20], [hour, undefined], [2 * hour, 21]);
  const until = (after: number) => storage.missing([temperature], start + after, start + after).map(({ to }) => to - start);
  expect(until(1.5 * hour)).toEqual([0]);
  expect(until(2 * hour)).toEqual([0, 2 * hour]);
});

test("an output that has never had a value lacks only the time before it was recorded", () => {
  record(temperature, "number");
  measured(temperature, [0, undefined]);
  expect(missing(day)).toEqual([[day - 1825 * day, 0]]);
  fill(temperature, -day, 0, [{ ts: -hour, value: 5 }]);
  expect(read(temperature)).toEqual([{ ts: -hour, value: 5 }, { ts: 0, missing: true }]);
  measured(temperature, [2 * day, 5]);
  expect(read(temperature)).toEqual([{ ts: -hour, value: 5 }, { ts: 0, missing: true }, { ts: 2 * day, value: 5 }]);
});

test("states are put into a gap, and what is not told stays unknown", () => {
  record(temperature, "number");
  measured(temperature, [0, 20], [10, undefined], [100, 25]);
  fill(temperature, 10, 100, [{ ts: 20, value: 21 }, { ts: 30, value: 22 }, { ts: 40, missing: true }, { ts: 50, value: 23 }]);
  expect(read(temperature)).toEqual([
    { ts: 0, value: 20 },
    { ts: 10, missing: true },
    { ts: 20, value: 21 },
    { ts: 30, value: 22 },
    { ts: 40, missing: true },
    { ts: 50, value: 23 },
    { ts: 100, value: 25 },
  ]);
  expect(missing(day).slice(1)).toEqual([]);
});

test("a gap disappears when the value was the same all the time", () => {
  record(on, "choice");
  measured(on, [0, true], [10, undefined], [100, true]);
  // The first is how it was when the time began.
  fill(on, 10, 100, [{ ts: 0, value: true }]);
  expect(read(on)).toEqual([{ ts: 0, value: true }]);
  measured(on, [200, true], [300, false]);
  expect(read(on)).toEqual([{ ts: 0, value: true }, { ts: 300, value: false }]);
});

test("a gap can be filled a piece at a time, and the rest is unknown meanwhile", () => {
  record(temperature, "number");
  measured(temperature, [0, 20], [10, undefined], [100, 25]);
  fill(temperature, 10, 50, [{ ts: 5, value: 20 }, { ts: 30, value: 22 }]);
  expect(read(temperature)).toEqual([{ ts: 0, value: 20 }, { ts: 30, value: 22 }, { ts: 50, missing: true }, { ts: 100, value: 25 }]);
  expect(missing(day)[1]).toEqual([50, 100]);
  fill(temperature, 50, 100, [{ ts: 30, value: 22 }, { ts: 60, value: 23 }]);
  expect(read(temperature)).toEqual([{ ts: 0, value: 20 }, { ts: 30, value: 22 }, { ts: 60, value: 23 }, { ts: 100, value: 25 }]);
});

test("what F1 knows itself is never changed", () => {
  record(temperature, "number");
  measured(temperature, [0, 20], [50, 21], [60, undefined], [70, 22]);
  const before = read(temperature);
  fill(temperature, 0, 60, [{ ts: 0, value: 1 }, { ts: 20, value: 2 }]);
  expect(read(temperature)).toEqual(before);
  fill(temperature, 40, 80, [{ ts: 40, value: 1 }, { ts: 65, value: 2 }, { ts: 75, value: 3 }]);
  expect(read(temperature)).toEqual([{ ts: 0, value: 20 }, { ts: 50, value: 21 }, { ts: 60, value: 1 }, { ts: 65, value: 2 }, { ts: 70, value: 22 }]);
});

test("compacted entries are put before and between the others, and only whole ones", () => {
  record(temperature, "number");
  measured(temperature, [0, 20], [1.5 * hour, undefined], [6 * hour, 25]);
  fill(temperature, -3 * hour, 0, [average(-3 * hour, 10), average(-hour, 12)]);
  fill(temperature, 1.5 * hour, 6 * hour, [average(hour), average(2 * hour), average(3 * hour), { ts: 5 * hour, value: 24 }]);
  expect(read(temperature)).toEqual([
    average(-3 * hour, 10),
    { ts: -2 * hour, missing: true },
    average(-hour, 12),
    { ts: 0, value: 20 },
    { ts: 1.5 * hour, missing: true },
    average(2 * hour),
    average(3 * hour),
    { ts: 4 * hour, missing: true },
    { ts: 5 * hour, value: 24 },
    { ts: 6 * hour, value: 25 },
  ]);
  expect(read(temperature, { entries: 3 })).toEqual(read(temperature).slice(-4));
});

test("a graph counts compacted entries between others with the time that they lasted", () => {
  record(temperature, "number");
  measured(temperature, [0, 10], [hour, undefined], [3 * hour, 40]);
  fill(temperature, hour, 3 * hour, [average(hour, 20), average(2 * hour, 30)]);
  const [first, second] = read(temperature, { from: start, to: start + 4 * hour, maxEntries: 2 });
  expect(first).toMatchObject({ ts: 0, until: 2 * hour, known: 2 * hour, average: 15, min: 10, max: 21 });
  expect(second).toMatchObject({ ts: 2 * hour, until: 4 * hour, known: 2 * hour, average: 35, min: 29, max: 40 });
});

test("what lies around compacted entries is compacted with age, without overlapping them", () => {
  for (const [address, itsAges] of [[temperature, ages], ["hue/daily:outputs.a", { everyEntry: 30, eachHour: 0, eachDay: 1825 }]] as const) {
    record(address, "number", itsAges);
    measured(address, [0, 10], [2.5 * hour, undefined], [6.5 * hour, 40], [7 * hour, 41], [50 * hour, 42]);
    fill(address, 2.5 * hour, 6.5 * hour, [average(3 * hour, 20), average(5 * hour, 30)]);
    compact(33 * day);
    const entries = read(address, {}, 34 * day).filter((entry) => "known" in entry);
    entries.forEach(({ ts }, index) => expect(ts).toBeGreaterThanOrEqual(entries[index - 1]?.until ?? 0));
    const known = entries.reduce((sum, entry) => sum + entry.known, 0);
    // Until the border, all but one hour and two halves.
    expect(entries.at(-1)!.until - known).toBe(2 * hour);
    const area = entries.reduce((sum, entry) => sum + entry.average! * entry.known, 0) / hour;
    expect(area).toBeCloseTo(2.5 * 10 + 20 + 30 + 0.5 * 40 + 43 * 41 + (entries.at(-1)!.until / hour - 50) * 42);
  }
});

test("compacted entries that are older than a year become days", () => {
  record(temperature, "number");
  measured(temperature, [0, 20]);
  const from = new Date(2025, 0, 10).getTime() - start;
  fill(temperature, from, from + 48 * hour, Array.from({ length: 48 }, (_, index) => average(from + index * hour, index < 24 ? 10 : 20 + (index % 2))));
  compact(day);
  expect(read(temperature).slice(0, 2)).toEqual([
    { ts: from, until: from + day, known: day, count: 0, average: 10, min: 9, max: 11 },
    { ts: from + day, until: from + 2 * day, known: day, count: 0, average: 20.5, min: 19, max: 22 },
  ]);
});

test("events are put into the time before and into a gap, once each", () => {
  record(pressed, "event");
  heard("known", pressed, 0);
  pressedAt(5);
  heard("unknown", pressed, 10);
  heard("known", pressed, 100);
  expect(missing(day)).toEqual([[day - 1825 * day, 0], [10, 100]]);
  fill(pressed, -200, 0, [{ ts: -200, missing: true, until: -100 }, { ts: -50, value: "early" }]);
  fill(pressed, 10, 60, [{ ts: 20, value: "a" }, { ts: 20, value: "b" }, { ts: 30, missing: true, until: 40 }]);
  expect(read(pressed)).toEqual([
    { ts: -200, missing: true, until: -100 },
    { ts: -50, value: "early" },
    { ts: 5, value: "short" },
    { ts: 20, value: "a" },
    { ts: 20, value: "b" },
    { ts: 30, missing: true, until: 40 },
    { ts: 60, missing: true, until: 100 },
  ]);
  expect(missing(day).slice(1)).toEqual([[60, 100]]);
  storage.askAgain();
  fill(pressed, -200, 100, [{ ts: -50, value: "early" }, { ts: 5, value: "short" }, { ts: 20, value: "a" }, { ts: 35, value: "c" }]);
  expect(read(pressed)).toEqual([
    { ts: -50, value: "early" },
    { ts: 5, value: "short" },
    { ts: 20, value: "a" },
    { ts: 20, value: "b" },
    { ts: 35, value: "c" },
  ]);
});

test("what has been asked for is not asked for again, until it is forgotten", () => {
  record(temperature, "number");
  measured(temperature, [0, 20], [hour, undefined], [2 * hour, 21]);
  fill(temperature, -10 * day, 0, []);
  fill(temperature, hour, 2 * hour, [{ ts: 1.5 * hour, value: 20.5 }]);
  expect(missing(day)).toEqual([[day - 1825 * day, -10 * day]]);
  storage.askAgain();
  expect(missing(day)).toEqual([[day - 1825 * day, 0], [hour, 1.5 * hour]]);
});

test("what an administrator has deleted is not asked for by itself", () => {
  record(temperature, "number");
  measured(temperature, [0, 20]);
  record(pressed, "event");
  heard("known", pressed, 0);
  storage.remove("hue/sensor", start + hour);
  storage.remove("hue/button", start + hour);
  expect(missing(day)).toEqual([]);
  storage.askAgain();
  expect(missing(day)).toEqual([[day - 1825 * day, hour], [day - 1825 * day, hour]]);
});

test("nothing is missing of a port that is not recorded, and nothing can be put into it", () => {
  expect(missing(day)).toEqual([]);
  fill(temperature, 0, day, [{ ts: 0, value: 1 }]);
  expect(read(temperature)).toEqual([]);
});

test("what has been asked for is remembered after a restart, and a file from before has only the time before its first event", async () => {
  const folder = await mkdtemp(join(tmpdir(), "f1-history-"));
  const file = join(folder, "history.sqlite");
  storage = openHistoryStorage(file, start);
  record(temperature, "number");
  measured(temperature, [0, 20]);
  record(pressed, "event");
  heard("known", pressed, 0);
  pressedAt(5);
  fill(temperature, -5000 * day, 0, []);
  storage.close(start + 10);

  const { Database } = await import("bun:sqlite");
  const older = new Database(file);
  older.run("ALTER TABLE series DROP COLUMN since");
  older.close();
  storage = openHistoryStorage(file, start + 50);
  measured(temperature, [60, 21]);
  heard("known", pressed, 60);
  expect(missing(day, temperature)).toEqual([[10, 60]]);
  expect(missing(day, pressed)).toEqual([[day - 1825 * day, 5], [10, 60]]);
  storage.close(start + 70);
  await rm(folder, { recursive: true });
  storage = openHistoryStorage();
});

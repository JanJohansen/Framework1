import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HistoryRequest } from "@f1/protocol";
import type { HistoryForm } from "../src/history/compacting.ts";
import { openHistoryStorage, type HistoryStorage, type PolicyAges } from "../src/history/storage.ts";

const second = 1000;
const hour = 3600 * second;
const day = 24 * hour;
/** Midnight where the tests run, since days begin there. */
const start = new Date(2026, 2, 2).getTime();
const temperature = "hue/sensor:outputs.temperature";
const on = "hue/lamp:outputs.on";
const pressed = "hue/button:outputs.pressed";
const measurement: PolicyAges = { everyEntry: 30, eachHour: 365, eachDay: 1825 };
const log: PolicyAges = { everyEntry: 30, eachHour: 0, eachDay: 0 };

let storage: HistoryStorage;
beforeEach(() => {
  storage = openHistoryStorage(undefined, start);
});
afterEach(() => storage.close(start));

function record(address: string, form: HistoryForm, ages = measurement, into = storage) {
  into.save([{ op: "record", address, form, ages }]);
}

/** Saves values of a state, each with the time after `start` when it was measured. It arrives at once. */
function measured(address: string, ...values: [after: number, value: unknown][]) {
  storage.save(values.map(([after, value]) => ({ op: "state", address, ts: start + after, value, now: start + after })));
}

/** What is read, with times after `start`. */
function read(address: string, request: HistoryRequest = {}, now = start + 40 * day, from = storage) {
  const { entries } = from.read(address, request, now);
  return entries.map((entry) => ({ ...entry, ts: entry.ts - start, ...("until" in entry && entry.until !== undefined && { until: entry.until - start }) }));
}

/** Compacts and deletes everything that is old enough at that time. */
function compact(now: number) {
  while (storage.compactNext(now));
}

test("a state is saved when it changes, and holds until the next entry", () => {
  record(temperature, "number");
  measured(temperature, [0, 20], [10, 20], [20, 21.5], [30, 20]);
  expect(read(temperature)).toEqual([
    { ts: 0, value: 20 },
    { ts: 20, value: 21.5 },
    { ts: 30, value: 20 },
  ]);
});

test("values of every form come back as they were", () => {
  const address = "a/b:outputs.c";
  record(address, "other");
  const values = [true, false, "text", "", 5, { red: 1, list: [1, null] }, ["a"], "+", "null"];
  measured(address, ...values.map((value, index): [number, unknown] => [index, value]));
  expect(read(address).map((entry) => (entry as { value: unknown }).value)).toEqual(values);
});

test("an event is saved each time, also with the same data and at the same time", () => {
  record(pressed, "event");
  storage.save([1, 1, 5].map((after) => ({ op: "event", address: pressed, ts: start + after, data: "short" })));
  storage.save([{ op: "event", address: pressed, ts: start + 3, data: undefined }]);
  expect(read(pressed)).toEqual([
    { ts: 1, value: "short" },
    { ts: 1, value: "short" },
    { ts: 3, value: null },
    { ts: 5, value: "short" },
  ]);
});

test("nothing is saved of a port that is not recorded, and its history is empty", () => {
  measured(on, [0, true]);
  expect(read(on)).toEqual([]);
});

test("a value that is taken away, and a port that cannot be heard, leave a gap", () => {
  record(on, "choice");
  measured(on, [0, true], [10, undefined], [20, true]);
  storage.save([{ op: "unknown", address: on, ts: start + 30 }, { op: "unknown", address: on, ts: start + 35 }]);
  measured(on, [40, true]);
  expect(read(on)).toEqual([
    { ts: 0, value: true },
    { ts: 10, missing: true },
    { ts: 20, value: true },
    { ts: 30, missing: true },
    { ts: 40, value: true },
  ]);
});

test("there was no gap if the owner says that the value has been the same since before it", () => {
  record(on, "choice");
  measured(on, [5, true]);
  storage.save([{ op: "unknown", address: on, ts: start + 30 }, { op: "state", address: on, ts: start + 5, value: true, now: start + 60 }]);
  measured(on, [70, false]);
  expect(read(on)).toEqual([
    { ts: 5, value: true },
    { ts: 70, value: false },
  ]);
});

test("another value with an old time is from when F1 heard of it", () => {
  record(on, "choice");
  measured(on, [5, true]);
  storage.save([{ op: "unknown", address: on, ts: start + 30 }, { op: "state", address: on, ts: start + 5, value: false, now: start + 60 }]);
  expect(read(on).slice(1)).toEqual([
    { ts: 30, missing: true },
    { ts: 60, value: false },
  ]);
});

test("a change that F1 did not hear before the gap is at its own time, and there was no gap if it holds since then", () => {
  record(on, "choice");
  measured(on, [5, true]);
  storage.save([{ op: "unknown", address: on, ts: start + 30 }, { op: "state", address: on, ts: start + 25, value: false, now: start + 60 }]);
  measured(on, [40, true]);
  expect(read(on)).toEqual([
    { ts: 5, value: true },
    { ts: 25, value: false },
    { ts: 40, value: true },
  ]);
});

test("a gap of an event says when F1 could hear it again, and what is told about later is in its place", () => {
  record(pressed, "event");
  storage.save([
    { op: "event", address: pressed, ts: start + 1, data: "a" },
    { op: "unknown", address: pressed, ts: start + 10 },
    { op: "known", address: pressed, ts: start + 20 },
    { op: "known", address: pressed, ts: start + 25 },
    { op: "event", address: pressed, ts: start + 15, data: "late" },
    { op: "event", address: pressed, ts: start + 30, data: "b" },
  ]);
  expect(read(pressed)).toEqual([
    { ts: 1, value: "a" },
    { ts: 10, missing: true, until: 20 },
    { ts: 15, value: "late" },
    { ts: 30, value: "b" },
  ]);
});

test("a period is read with how the state was when it began, and the latest entries with a number of them", () => {
  record(temperature, "number");
  measured(temperature, [0, 1], [10, 2], [20, 3], [30, 4]);
  expect(read(temperature, { from: start + 15, to: start + 30 })).toEqual([
    { ts: 10, value: 2 },
    { ts: 20, value: 3 },
  ]);
  expect(read(temperature, { seconds: 1 }, start + 20 + second)).toHaveLength(3);
  expect(read(temperature, { entries: 2 })).toEqual([
    { ts: 20, value: 3 },
    { ts: 30, value: 4 },
  ]);
  expect(storage.read(temperature, { entries: 2 }, start + 50)).toMatchObject({ isCut: true, to: start + 50 });
  expect(storage.read(temperature, { entries: 4 }, start + 50)).not.toHaveProperty("isCut");
});

test("an answer about numbers is compacted to the highest number of entries, with averages weighted by time", () => {
  record(temperature, "number");
  // 10 for a quarter of each period of 100, and 20 for the rest.
  measured(temperature, ...Array.from({ length: 10 }, (_, index): [number, number][] => [[index * 100, 10], [index * 100 + 25, 20]]).flat());
  const entries = read(temperature, { from: start, to: start + 1000, maxEntries: 10 });
  expect(entries).toHaveLength(10);
  expect(entries[3]).toEqual({ ts: 300, until: 400, known: 100, count: 2, average: 17.5, min: 10, max: 20 });
});

test("a compacted answer leaves out what is not known, and does not repeat what never changed", () => {
  record(on, "choice");
  measured(on, [0, true], [40, false], [60, true], [100, undefined], [250, false], [900, true], [950, false]);
  expect(read(on, { from: start, to: start + 1000, maxEntries: 5 })).toEqual([
    { ts: 0, until: 200, known: 100, count: 3, durations: [{ value: true, duration: 80 }, { value: false, duration: 20 }] },
    { ts: 200, until: 400, known: 150, count: 1, durations: [{ value: false, duration: 150 }] },
    { ts: 400, until: 800, known: 400, count: 0, durations: [{ value: false, duration: 400 }] },
    { ts: 800, until: 1000, known: 200, count: 2, durations: [{ value: false, duration: 150 }, { value: true, duration: 50 }] },
  ]);
});

test("too many events are counted, and too many texts are cut", () => {
  record(pressed, "event");
  storage.save(Array.from({ length: 100 }, (_, index) => ({ op: "event" as const, address: pressed, ts: start + index, data: "short" })));
  expect(read(pressed, { from: start, to: start + 100, maxEntries: 2 })).toEqual([
    { ts: 0, until: 50, known: 50, count: 50 },
    { ts: 50, until: 100, known: 50, count: 50 },
  ]);
  const text = "a/b:outputs.text";
  record(text, "other", log);
  measured(text, ...Array.from({ length: 10 }, (_, index): [number, string] => [index, `text ${index}`]));
  const cut = storage.read(text, { from: start, to: start + 100, maxEntries: 3 }, start + 100);
  expect(cut.entries.map((entry) => (entry as { value: unknown }).value)).toEqual(["text 7", "text 8", "text 9"]);
  expect(cut.isCut).toBe(true);
});

test("old numbers are compacted into hours and then into days, and are deleted in the end", () => {
  record(temperature, "number");
  // Each hour begins with 10 for a quarter, and has 20 for the rest.
  measured(temperature, ...Array.from({ length: 48 }, (_, index): [number, number][] => [[index * hour, 10], [index * hour + hour / 4, 20]]).flat());
  compact(start + 31 * day + 2 * hour);
  const entries = read(temperature, {}, start + 32 * day);
  expect(entries.slice(0, 2)).toEqual([
    { ts: 0, until: hour, known: hour, count: 2, average: 17.5, min: 10, max: 20 },
    { ts: hour, until: 2 * hour, known: hour, count: 2, average: 17.5, min: 10, max: 20 },
  ]);
  // The first 26 hours are compacted, and the rest is as it was. The value at the border is kept, since it still held.
  expect(entries.filter((entry) => "until" in entry)).toHaveLength(26);
  expect(entries.slice(26, 29)).toEqual([
    { ts: 26 * hour, value: 20 },
    { ts: 26 * hour, value: 10 },
    { ts: 26 * hour + hour / 4, value: 20 },
  ]);

  compact(start + 366 * day);
  expect(read(temperature, { to: start + 3 * day }, start + 366 * day)[0]).toEqual({ ts: 0, until: day, known: day, count: 48, average: 17.5, min: 10, max: 20 });
  compact(start + 1826 * day);
  expect(read(temperature, {}, start + 1826 * day)[0]!.ts).toBeGreaterThanOrEqual(day);
});

test("a value that does not change is one entry, however many hours have passed and however often they are compacted", () => {
  record(temperature, "number");
  measured(temperature, [0, 20]);
  for (let hours = 1; hours <= 5; hours++) compact(start + 40 * day + hours * hour);
  expect(read(temperature, {}, start + 41 * day)).toEqual([
    { ts: 0, until: 10 * day + 5 * hour, known: 10 * day + 5 * hour, count: 1, average: 20, min: 20, max: 20 },
    { ts: 10 * day + 5 * hour, value: 20 },
  ]);
});

test("choices are compacted into days at once when their policy has no hours", () => {
  record(on, "choice", { everyEntry: 10, eachHour: 0, eachDay: 100 });
  measured(on, [0, "on"], [6 * hour, "off"], [day + hour, "on"]);
  compact(start + 12 * day);
  expect(read(on).slice(0, 2)).toEqual([
    { ts: 0, until: day, known: day, count: 2, durations: [{ value: "on", duration: 6 * hour }, { value: "off", duration: 18 * hour }] },
    { ts: day, until: 2 * day, known: day, count: 1, durations: [{ value: "off", duration: hour }, { value: "on", duration: 23 * hour }] },
  ]);
});

test("old texts are deleted, except the one that still holds, and old events are counted", () => {
  const text = "a/b:outputs.text";
  record(text, "other", log);
  measured(text, [0, "first"], [day, "second"], [40 * day, "third"]);
  record(pressed, "event");
  storage.save([1, 2, hour + 1, 35 * day].map((after) => ({ op: "event", address: pressed, ts: start + after, data: "x" })));
  compact(start + 32 * day);
  expect(read(text, {}, start + 41 * day)).toEqual([
    { ts: 2 * day, value: "second" },
    { ts: 40 * day, value: "third" },
  ]);
  expect(read(pressed)).toEqual([
    { ts: 0, until: hour, known: hour, count: 2 },
    { ts: hour, until: 2 * hour, known: hour, count: 1 },
    { ts: 35 * day, value: "x" },
  ]);
});

test("what is not known stays unknown when it is compacted", () => {
  record(temperature, "number");
  measured(temperature, [0, 10], [hour / 2, undefined], [5 * hour, 30]);
  compact(start + 31 * day);
  const entries = read(temperature, {}, start + 31 * day);
  expect(entries[0]).toEqual({ ts: 0, until: hour, known: hour / 2, count: 1, average: 10, min: 10, max: 10 });
  expect(entries[1]).toEqual({ ts: hour, missing: true });
  expect(entries[2]).toMatchObject({ ts: 5 * hour, average: 30 });
});

test("a port with very many entries is compacted a little at a time", () => {
  record(temperature, "number");
  const count = 50_000;
  storage.save(Array.from({ length: count }, (_, index) => ({ op: "state" as const, address: temperature, ts: start + index * 1000, value: index % 7, now: start })));
  let steps = 1;
  while (storage.compactNext(start + 40 * day)) steps++;
  expect(steps).toBeGreaterThan(2);
  const entries = read(temperature) as { count?: number }[];
  expect(entries.reduce((sum, entry) => sum + (entry.count ?? 0), 0)).toBe(count);
});

test("the history of a port or of an object can be deleted, and what holds now is kept", () => {
  const brightness = "hue/lamp:outputs.brightness";
  for (const address of [on, brightness, temperature]) record(address, "number");
  for (const address of [on, brightness, temperature]) measured(address, [0, 1], [10, 2]);
  compact(start + 31 * day);
  storage.remove(on, start + 35 * day);
  expect(read(on)).toEqual([{ ts: 35 * day, value: 2 }]);
  expect(read(brightness).length).toBeGreaterThan(1);
  storage.remove("hue/lamp", start + 36 * day);
  expect(read(brightness)).toEqual([{ ts: 36 * day, value: 2 }]);
  expect(read(temperature).length).toBeGreaterThan(1);
  expect(storage.size().ports).toBe(3);
});

test("history survives a restart, and what happened while F1 did not run is a gap", async () => {
  const folder = await mkdtemp(join(tmpdir(), "f1-history-"));
  const file = join(folder, "history.sqlite");
  const first = openHistoryStorage(file, start);
  for (const [address, form] of [[on, "choice"], [temperature, "number"], [pressed, "event"]] as const) record(address, form, measurement, first);
  first.save([{ op: "state", address: on, ts: start, value: true, now: start }, { op: "state", address: temperature, ts: start, value: 20, now: start }]);
  first.running(start + 100);
  // As after a power failure: another one opens the file, and this one never says goodbye.
  const second = openHistoryStorage(file, start + 500);
  second.save([
    { op: "state", address: on, ts: start, value: true, now: start + 500 },
    { op: "state", address: temperature, ts: start + 300, value: 21, now: start + 500 },
    { op: "known", address: pressed, ts: start + 500 },
  ]);
  expect(read(on, {}, start + 600, second)).toEqual([{ ts: 0, value: true }]);
  expect(read(temperature, {}, start + 600, second)).toEqual([{ ts: 0, value: 20 }, { ts: 100, missing: true }, { ts: 300, value: 21 }]);
  expect(read(pressed, {}, start + 600, second)).toEqual([{ ts: 100, missing: true, until: 500 }]);
  expect(second.size().bytes).toBeGreaterThan(0);
  first.close(start + 100);
  second.close(start + 600);
  await rm(folder, { recursive: true, force: true });
});

test("when the clock has been set back, a change is saved with the time of the latest entry, and nothing is lost", () => {
  record(temperature, "number");
  measured(temperature, [hour, 20], [10, 21], [20, 22], [2 * hour, 23]);
  expect(read(temperature)).toEqual([
    { ts: hour, value: 20 },
    { ts: hour, value: 21 },
    { ts: hour, value: 22 },
    { ts: 2 * hour, value: 23 },
  ]);
});

test("nor is one after a gap that began later than what the clock says now", () => {
  record(on, "choice");
  measured(on, [0, true]);
  storage.save([{ op: "unknown", address: on, ts: start + hour }]);
  storage.save([{ op: "state", address: on, ts: start - 10, value: false, now: start + 5 }]);
  expect(read(on)).toEqual([
    { ts: 0, value: true },
    { ts: hour, missing: true },
    { ts: hour, value: false },
  ]);
});

for (const [name, ages] of [["hours", measurement], ["nothing", log]] as const) {
  test(`there was no gap either when it is so old that it has been compacted into ${name}`, () => {
    record(temperature, "number", ages);
    measured(temperature, [0, 20]);
    storage.save([{ op: "unknown", address: temperature, ts: start + 5.5 * hour }]);
    compact(start + 40 * day);
    storage.save([{ op: "state", address: temperature, ts: start, value: 20, now: start + 40 * day }]);
    const entries = read(temperature, {}, start + 41 * day);
    expect(entries.some((entry) => "missing" in entry)).toBe(false);
    expect(entries.at(-1)).toMatchObject({ value: 20 });
    // Also when F1 has been restarted in between, which reads what is there.
    measured(temperature, [41 * day, 21]);
    expect(read(temperature, { entries: 1 }, start + 42 * day)).toEqual([{ ts: 41 * day, value: 21 }]);
  });
}

test("entries for days do not overlap one that lasts for several days", () => {
  const ages = { everyEntry: 1, eachHour: 2, eachDay: 1825 };
  record(temperature, "number", ages);
  measured(temperature, [0, 20], [hour, 21], [9 * hour, 22], [111 * hour, 23], [112 * hour, 24], [130 * hour, 25]);
  for (const age of [3, 6, 9, 9, 20]) compact(start + age * day);
  const entries = read(temperature, {}, start + 21 * day).filter((entry) => "until" in entry) as { ts: number; until: number; known: number }[];
  for (const [index, { ts }] of entries.entries()) expect(ts).toBeGreaterThanOrEqual(entries[index - 1]?.until ?? 0);
  expect(entries.every(({ ts, until, known }) => known <= until - ts)).toBe(true);
  expect(entries[0]).toMatchObject({ ts: 0, until: 9 * hour, known: 9 * hour, count: 2 });
});

test("a port keeps its own history when saving has failed", async () => {
  const folder = await mkdtemp(join(tmpdir(), "f1-history-"));
  const file = join(folder, "history.sqlite");
  const first = openHistoryStorage(file, start);
  const cannotBeSaved = { op: "state", address: on, ts: start, value: 1n, now: start } as const;
  expect(() => first.save([{ op: "record", address: on, form: "choice", ages: measurement }, { op: "record", address: temperature, form: "number", ages: measurement }, cannotBeSaved])).toThrow();
  // Nothing of it counts, so all of it can be given again.
  first.save([{ op: "record", address: temperature, form: "number", ages: measurement }, { op: "state", address: temperature, ts: start, value: 20, now: start }]);
  expect(() => first.save([{ op: "state", address: temperature, ts: start + 5, value: 21, now: start + 5 }, cannotBeSaved, { op: "record", address: on, form: "choice", ages: measurement }, cannotBeSaved])).toThrow();
  first.save([{ op: "state", address: temperature, ts: start + 5, value: 21, now: start + 5 }]);
  first.close(start + 10);
  const again = openHistoryStorage(file, start + 10);
  expect(read(temperature, {}, start + hour, again)).toEqual([{ ts: 0, value: 20 }, { ts: 5, value: 21 }, { ts: 10, missing: true }]);
  expect(read(on, {}, start + hour, again)).toEqual([]);
  again.close(start + 20);
  await rm(folder, { recursive: true });
});

test("the answer says whether it is about a state or an event, as soon as something is recorded", () => {
  record(pressed, "event");
  record(on, "choice");
  const portTypeOf = (address: string) => storage.read(address, {}, start).portType;
  expect([pressed, on, temperature].map(portTypeOf)).toEqual(["event", "state", undefined]);
});

test("the size of each port is close to what the file takes, and only what has changed is counted again", () => {
  const all = Array.from({ length: 200 }, (_, port) => `hue/sensor-${port}:outputs.temperature`);
  const before = storage.size().bytes;
  for (const address of all) record(address, "number");
  for (const address of all) measured(address, ...Array.from({ length: 500 }, (_, index): [number, number] => [index * hour, index / 7]));
  const now = start + 500 * hour;
  const sizes = storage.sizes(now)!;
  expect(sizes).toHaveLength(200);
  expect(sizes[0]).toMatchObject({ address: all[0], entries: 500, since: start });
  const taken = storage.size().bytes - before;
  const told = sizes.reduce((sum, { bytes }) => sum + bytes, 0);
  expect(told / taken).toBeGreaterThan(0.8);
  expect(told / taken).toBeLessThan(1.25);

  measured(all[3]!, [500 * hour, -1]);
  storage.remove("hue/sensor-4", now);
  const after = new Map(storage.sizes(now)!.map((size) => [size.address, size.entries]));
  expect([after.get(all[2]!), after.get(all[3]!), after.get(all[4]!)]).toEqual([500, 501, 1]);
});

test("the size of a port says what values it has, as far as they show it", () => {
  const values = { on: ["choice", true], mode: ["choice", "eco"], note: ["other", "x"], place: ["other", { x: 1 }], level: ["number", 5] } as const;
  for (const [name, [form, value]] of Object.entries(values)) {
    record(`hue/a:outputs.${name}`, form);
    storage.save([{ op: "state", address: `hue/a:outputs.${name}`, ts: start, value, now: start }]);
  }
  const valueGroups = Object.fromEntries(storage.sizes(start)!.map(({ address, valueGroup }) => [address.split(".")[1], valueGroup]));
  expect(valueGroups).toEqual({ on: "boolean", mode: "choice", note: "text", place: "other", level: "number" });
});

test("counting stops when its time is over, and goes on the next time", () => {
  for (const port of [1, 2, 3]) {
    record(`hue/sensor-${port}:outputs.temperature`, "number");
    measured(`hue/sensor-${port}:outputs.temperature`, [0, 20]);
  }
  expect(storage.sizes(start, -1)).toBeUndefined();
  // What changes all the time does not make it go on for ever.
  measured("hue/sensor-3:outputs.temperature", [hour, 21]);
  expect(storage.sizes(start, -1)).toBeUndefined();
  expect(storage.sizes(start, -1)).toHaveLength(3);
});

test("what a port will take is close to what it takes when it has been recorded for as long as its policy says", () => {
  const forms = [["hue/number:outputs.a", "number", (index: number) => index % 97], ["hue/choice:outputs.a", "choice", (index: number) => index % 2 === 0], ["hue/text:outputs.a", "other", (index: number) => `line ${index}`]] as const;
  const ages = { everyEntry: 4, eachHour: 8, eachDay: 20 };
  const fill = (days: number, from: number) => {
    for (let index = from * 48; index < days * 48; index++) for (const [address, , valueAt] of forms) measured(address, [index * (hour / 2), valueAt(index)]);
  };
  for (const [address, form] of forms) record(address, form, ages);
  fill(2, 0);
  const expected = storage.sizes(start + 2 * day)!.map(({ expectedBytes }) => expectedBytes!);
  for (let days = 3; days <= 25; days++) {
    fill(days, days - 1);
    compact(start + days * day);
  }
  const taken = storage.sizes(start + 25 * day)!.map(({ bytes }) => bytes);
  expected.forEach((bytes, index) => {
    expect(bytes / taken[index]!).toBeGreaterThan(0.7);
    expect(bytes / taken[index]!).toBeLessThan(1.4);
  });
});

test("nothing is expected of a port that has been recorded for less than an hour", () => {
  record(temperature, "number");
  measured(temperature, [0, 20], [hour / 4, 21]);
  expect(storage.sizes(start + hour / 2)![0]).not.toHaveProperty("expectedBytes");
  expect(storage.sizes(start + hour)![0]).toHaveProperty("expectedBytes");
});

test("the history of an owner that has got another name follows it", async () => {
  const folder = await mkdtemp(join(tmpdir(), "f1-history-renamed-"));
  const file = join(folder, "history.sqlite");
  const change = (address: string) => [{ op: "record", address, form: "values", ages: log } as const, { op: "event", address, ts: start + second, data: "said" } as const];
  const before = openHistoryStorage(file, start);
  before.save([...change("robots/robot-1:outputs.said"), ...change("robots-2/robot-1:outputs.said")] as never);
  before.close(start + 2 * second);
  const after = openHistoryStorage(file, start + 3 * second, { robots: "machines" });
  expect(after.sizes(start + 3 * second)!.map(({ address }) => address).sort()).toEqual(["machines/robot-1:outputs.said", "robots-2/robot-1:outputs.said"]);
  after.close(start + 4 * second);
  await rm(folder, { recursive: true, force: true });
});

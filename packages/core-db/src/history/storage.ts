import { Database } from "bun:sqlite";
import type { CompactedEntry, History, HistoryEntry, HistoryRequest } from "@f1/protocol";
import { kindOf, sizeOf, type PortCount, type PortSize } from "./port-size.ts";
import { compact, dayLength, days, equalPeriods, hours, joined, type HistoryForm, type Part, type Periods } from "./compacting.ts";

/** The ages in days up to which every entry is kept, then one for each hour, and then one for each day. An age that is not higher than the one before it means nothing. */
export interface PolicyAges {
  readonly everyEntry: number;
  readonly eachHour: number;
  readonly eachDay: number;
}

/** Something to save. The address is that of an output. Nothing is saved of an address before `record` has been given for it. */
export type HistoryChange =
  /** The port is recorded in this way from now on. What has been saved of it follows the ages too. */
  | { readonly op: "record"; readonly address: string; readonly form: HistoryForm; readonly ages: PolicyAges }
  /** The value of a state. It can be given again at any time. `now` is when F1 heard of it, and `ts` is when it was measured. */
  | { readonly op: "state"; readonly address: string; readonly ts: number; readonly value: unknown; readonly now: number }
  | { readonly op: "event"; readonly address: string; readonly ts: number; readonly data: unknown }
  /** F1 cannot know anything about the port from this time on. */
  | { readonly op: "unknown"; readonly address: string; readonly ts: number }
  /** F1 hears an event again. A state is known again when its value is given. */
  | { readonly op: "known"; readonly address: string; readonly ts: number };

/**
 * Where history is kept: a SQLite file with the entries of each port. `openHistoryStorage` opens it. Everything is done at once and can take
 * some milliseconds, so in daily use it runs on a thread of its own, behind `HistoryKeeper`.
 */
export interface HistoryStorage {
  /** If it fails, nothing of it is saved, and all of it can be given again. */
  save(changes: readonly HistoryChange[]): void;
  /** The history without what the Core DB knows about how the port is recorded now. */
  read(address: string, request: HistoryRequest, now: number): Omit<History, "recording">;
  /**
   * Compacts and deletes what is old enough on the next port, or a part of it if there is much. Returns whether to call it again. After
   * `false`, it begins with the first port again.
   */
  compactNext(now: number): boolean;
  /** Deletes the history of a port, or of all ports of an object. What holds now is kept as the first entry of the new history. */
  remove(target: string, now: number): void;
  /** Notes that F1 is running. When the file is opened again, everything after the last time is unknown. */
  running(now: number): void;
  size(): HistorySize;
  /**
   * How much there is of each port. Only what has changed since the last time is counted again, and that can take a while the first time. It stops after
   * `mostMs`, and is to be called again when it returns `undefined`.
   */
  sizes(now: number, mostMs?: number): PortSize[] | undefined;
  close(now: number): void;
}

export interface HistorySize {
  readonly bytes: number;
  /** How many ports there is history of. */
  readonly ports: number;
}

/** A port as it is saved. */
interface Series {
  readonly id: number;
  form: HistoryForm;
  ages: PolicyAges;
  /** The time from which nothing is known, or `null` while F1 can hear the port. */
  gap: number | null;
  /** The latest value of a state that is known, as it is saved. `undefined` if there has been none. */
  last?: { readonly ts: number; readonly saved: Saved };
}

/**
 * A value in the file. A number is saved as it is, and everything else as JSON. Two things are no values: `null` is the start of a gap,
 * and the text `+` says that F1 hears an event again.
 */
type Saved = number | string | null;
const heardAgain = "+";

interface Row {
  readonly ts: number;
  /** Tells entries with the same time apart. It is -1 for what still held when the entries before it were compacted. */
  readonly seq: number;
  readonly value: Saved;
}

interface CompactedRow {
  ts: number;
  until: number;
  known: number;
  count: number;
  average: number | null;
  min: number | null;
  max: number | null;
  durations: string | null;
}

/** How many entries are compacted at a time. It takes some tens of milliseconds. */
const compactedAtOnce = 20_000;
/** How many entries an answer has when nothing is said about it, and the most that can be asked for. */
const usualEntries = 1000;
const mostEntries = 10_000;
/** An entry for a day can be shorter when the clocks change, and an entry for hours in which nothing changed can be longer than an hour. */
const nearlyDay = 22 * 3_600_000;

/** Without a file, everything is in memory and is gone afterwards. `now` ends the gap in which F1 did not run. */
export function openHistoryStorage(file = ":memory:", now = Date.now()): HistoryStorage {
  const database = new Database(file);
  database.run("PRAGMA busy_timeout = 5000");
  // Must come before the first table. Space that is no longer used can then be given back a little at a time.
  database.run("PRAGMA auto_vacuum = INCREMENTAL");
  database.run("PRAGMA journal_mode = WAL");
  // A power failure can lose the last moments, but never damages the file.
  database.run("PRAGMA synchronous = NORMAL");
  // In KiB. The entries of each port are together, so saving touches as many places as there are ports.
  database.run("PRAGMA cache_size = -32768");
  database.run("CREATE TABLE IF NOT EXISTS series (id INTEGER PRIMARY KEY, address TEXT NOT NULL UNIQUE, form TEXT NOT NULL, ages TEXT NOT NULL, gap INTEGER)");
  database.run("CREATE TABLE IF NOT EXISTS entries (series INTEGER, ts INTEGER, seq INTEGER, value, PRIMARY KEY (series, ts, seq)) WITHOUT ROWID");
  database.run(
    `CREATE TABLE IF NOT EXISTS compacted (series INTEGER, ts INTEGER, until INTEGER, known INTEGER, count INTEGER, average REAL, min REAL, max REAL, durations TEXT,
     PRIMARY KEY (series, ts)) WITHOUT ROWID`,
  );
  database.run("CREATE TABLE IF NOT EXISTS running (id INTEGER PRIMARY KEY CHECK (id = 1), ts INTEGER NOT NULL)");

  const compactedFields = "ts, until, known, count, average, min, max, durations";
  const sql = {
    addSeries: database.query<{ id: number }, [string, string, string]>("INSERT INTO series (address, form, ages) VALUES (?, ?, ?) RETURNING id"),
    changeSeries: database.query("UPDATE series SET form = ?, ages = ? WHERE id = ?"),
    setGap: database.query("UPDATE series SET gap = ? WHERE id = ?"),
    add: database.query("INSERT INTO entries (series, ts, seq, value) VALUES (?1, ?2, coalesce((SELECT max(seq) FROM entries WHERE series = ?1 AND ts = ?2), -1) + 1, ?3)"),
    keep: database.query("INSERT OR REPLACE INTO entries (series, ts, seq, value) VALUES (?, ?, -1, ?)"),
    remove: database.query("DELETE FROM entries WHERE series = ? AND ts = ? AND seq = ?"),
    lastKnown: database.query<Row, [number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND value IS NOT NULL ORDER BY ts DESC, seq DESC LIMIT 1"),
    lastBefore: database.query<Row, [number, number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND ts < ? ORDER BY ts DESC, seq DESC LIMIT 1"),
    between: database.query<Row, [number, number, number, number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND ts >= ? AND ts < ? ORDER BY ts, seq LIMIT ?"),
    countBetween: database.query<{ count: number }, [number, number, number]>("SELECT count(*) AS count FROM entries WHERE series = ? AND ts >= ? AND ts < ?"),
    fromLatest: database.query<{ ts: number }, [number, number, number]>("SELECT ts FROM entries WHERE series = ? AND ts < ? ORDER BY ts DESC, seq DESC LIMIT 1 OFFSET ?"),
    removeBefore: database.query("DELETE FROM entries WHERE series = ? AND ts < ?"),
    compactedBetween: database.query<CompactedRow, [number, number, number]>(`SELECT ${compactedFields} FROM compacted WHERE series = ? AND until > ? AND ts < ? ORDER BY ts`),
    compactedFromLatest: database.query<{ ts: number }, [number, number, number]>("SELECT ts FROM compacted WHERE series = ? AND ts < ? ORDER BY ts DESC LIMIT 1 OFFSET ?"),
    lastCompacted: database.query<CompactedRow, [number]>(`SELECT ${compactedFields} FROM compacted WHERE series = ? ORDER BY ts DESC LIMIT 1`),
    firstShort: database.query<{ ts: number | null }, [number, number, number]>("SELECT min(ts) AS ts FROM compacted WHERE series = ? AND until <= ? AND until - ts < ?"),
    saveCompacted: database.query(`INSERT OR REPLACE INTO compacted (series, ${compactedFields}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    removeCompacted: database.query("DELETE FROM compacted WHERE series = ? AND ts = ?"),
    removeCompactedBefore: database.query("DELETE FROM compacted WHERE series = ? AND until <= ?"),
    countEntries: database.query<{ entries: number; first: number | null; valueBytes: number | null }, [number]>(
      "SELECT count(*) AS entries, min(ts) AS first, sum(CASE typeof(value) WHEN 'text' THEN length(CAST(value AS BLOB)) ELSE 8 END) AS valueBytes FROM entries WHERE series = ?",
    ),
    countCompacted: database.query<{ compacted: number; firstCompacted: number | null; durationBytes: number | null }, [number]>(
      "SELECT count(*) AS compacted, min(ts) AS firstCompacted, sum(length(durations)) AS durationBytes FROM compacted WHERE series = ?",
    ),
    setRunning: database.query("INSERT OR REPLACE INTO running (id, ts) VALUES (1, ?)"),
  };

  const known = new Map<string, Series>();
  /** The ports that are left to compact. */
  let left: Series[] = [];
  /** What was counted of each port, by its number, and which have changed since then. */
  const counted = new Map<number, PortCount>();
  const changed = new Set<number>();
  /** The ports that are left to count. One that changes meanwhile waits for the next time, since counting could otherwise go on for ever. */
  let toCount: number[] | undefined;
  /** Finds out from the file how everything is. */
  function readKnown() {
    counted.clear();
    changed.clear();
    toCount = undefined;
    known.clear();
    left = [];
    for (const { address, ages, ...series } of database.query<{ id: number; address: string; form: HistoryForm; ages: string; gap: number | null }, []>("SELECT * FROM series").all()) {
      const last = series.form === "event" ? undefined : sql.lastKnown.get(series.id);
      known.set(address, { ...series, ages: JSON.parse(ages), ...(last && { last: { ts: last.ts, saved: last.value } }) });
    }
  }
  readKnown();
  const lastRunning = database.query<{ ts: number }, []>("SELECT ts FROM running").get()?.ts;

  /** Carries out all of it or nothing, also in what is remembered here. A port would otherwise go on with a number that the file gives to another one. */
  function atomic<Given extends unknown[]>(carryOut: (...given: Given) => void): (...given: Given) => void {
    const inFile = database.transaction(carryOut);
    return (...given) => {
      try {
        inFile(...given);
      } catch (error) {
        readKnown();
        throw error;
      }
    };
  }

  const save = atomic((changes: readonly HistoryChange[]) => {
    for (const change of changes) {
      const series = known.get(change.address);
      if (series !== undefined) changed.add(series.id);
      if (change.op === "record") record(series, change);
      else if (series === undefined) continue;
      else if (change.op === "state") saveState(series, change);
      else if (change.op === "event") sql.add.run(series.id, change.ts, JSON.stringify(change.data ?? null));
      else if (change.op === "unknown") beginGap(series, change.ts);
      else if (series.gap !== null) {
        sql.add.run(series.id, Math.max(change.ts, series.gap), heardAgain);
        setGap(series, null);
      }
    }
  });
  database.transaction(() => {
    if (lastRunning !== undefined) for (const series of known.values()) beginGap(series, lastRunning);
    sql.setRunning.run(now);
  })();

  function record(series: Series | undefined, { address, form, ages }: Extract<HistoryChange, { op: "record" }>) {
    if (series === undefined) {
      known.set(address, { id: sql.addSeries.get(address, form, JSON.stringify(ages))!.id, form, ages, gap: null });
    } else if (series.form !== form || !Bun.deepEquals(series.ages, ages)) {
      Object.assign(series, { form, ages });
      sql.changeSeries.run(form, JSON.stringify(ages), series.id);
    }
  }

  function saveState(series: Series, { ts, value, now }: Extract<HistoryChange, { op: "state" }>) {
    if (value === undefined || value === null) return beginGap(series, ts);
    const { last, gap } = series;
    const saved = typeof value === "number" ? value : JSON.stringify(value);
    const isSame = last !== undefined && isSameValue(last.saved, saved);
    if (gap !== null) {
      setGap(series, null);
      // It has held since before the gap: it is the one that F1 knew, or one that F1 did not hear just before the gap.
      const isFromBefore = isSame ? ts <= gap : ts < gap;
      if (isFromBefore && (isSame || last === undefined || ts > last.ts)) {
        const compactedTo = removeGap(series.id, gap);
        if (compactedTo !== undefined) {
          keepAt(series.id, compactedTo, saved);
          series.last = { ts: compactedTo, saved };
          return;
        }
        if (isSame) return;
      } else {
        // An even older one is from when F1 believed something else.
        ts = Math.max(isFromBefore ? now : ts, gap);
      }
    } else if (isSame) return;
    // The clock can have been set back, and the order of arrival then decides.
    ts = Math.max(ts, last?.ts ?? ts);
    sql.add.run(series.id, ts, saved);
    series.last = { ts, saved };
  }

  /** Removes the mark of the gap that the port ends with. If what was before it has been compacted, it returns until when. */
  function removeGap(id: number, gap: number): number | undefined {
    const mark = sql.lastBefore.get(id, Infinity);
    if (mark?.value !== null) return undefined;
    sql.remove.run(id, mark.ts, mark.seq);
    return mark.ts > gap ? mark.ts : undefined;
  }

  function beginGap(series: Series, ts: number) {
    if (series.gap !== null) return;
    const from = Math.max(ts, series.last?.ts ?? ts);
    if (series.last !== undefined || series.form === "event") sql.add.run(series.id, from, null);
    setGap(series, from);
  }

  function setGap(series: Series, gap: number | null) {
    series.gap = gap;
    sql.setGap.run(gap, series.id);
  }

  /** What the rows say, in the form that can be compacted. The last of them holds until `to`. */
  function* partsOf(rows: Iterable<Row>, form: HistoryForm, from: number, to: number): Generator<Part> {
    let since = from;
    // Before the first row, nothing is known of a state, while F1 has heard an event that has not happened.
    let current: { value?: unknown } | undefined = form === "event" ? {} : undefined;
    for (const { ts, seq, value } of rows) {
      if (current !== undefined && ts > since) yield { from: since, to: ts, ...current };
      since = Math.max(since, ts);
      const isMark = value === null || (form === "event" && value === heardAgain);
      if (!isMark && seq >= 0 && ts >= from) yield { at: ts };
      if (value === null) current = undefined;
      else if (form !== "event") current = { value: valueOf(value) };
      else if (isMark) current = {};
    }
    if (current !== undefined && to > since) yield { from: since, to, ...current };
  }

  /** Compacts the oldest entries of a port until the time, or deletes them. Returns whether there are more. */
  function compactEntries({ id, form }: Series, until: number, periods: Periods | undefined): boolean {
    if (periods === undefined || form === "other") {
      const held = sql.lastBefore.get(id, until);
      if (!held || (held.seq === -1 && held.ts === until)) return false;
      sql.removeBefore.run(id, until);
      if (form !== "event" || held.value === null) keepAt(id, until, held.value);
      return false;
    }
    let border = periods.startOf(until);
    let rows = sql.between.all(id, -Infinity, border, compactedAtOnce + 1);
    const [first] = rows;
    if (first === undefined) return false;
    const isMore = rows.length > compactedAtOnce;
    if (isMore) {
      // Only whole periods can be compacted, and the first may have more entries than this.
      const firstEnd = periods.endOf(periods.startOf(first.ts));
      border = Math.max(periods.startOf(rows.at(-1)!.ts), firstEnd);
      rows = border === firstEnd ? sql.between.all(id, -Infinity, border, -1) : rows.filter(({ ts }) => ts < border);
    }
    const from = form === "event" ? periods.startOf(first.ts) : first.ts;
    addCompacted(id, compact(partsOf(rows, form, from, border), form, periods));
    sql.removeBefore.run(id, border);
    const held = rows.at(-1)!.value;
    if (form !== "event" || held === null) keepAt(id, border, held);
    return isMore;
  }

  /** Keeps what held when everything before the time was removed. An event does not hold, but a gap does. */
  function keepAt(id: number, ts: number, value: Saved) {
    sql.keep.run(id, ts, value);
  }

  /** Saves entries that come after all that are there. One that only goes on like the one before becomes a part of it. */
  function addCompacted(id: number, entries: Iterable<CompactedEntry>) {
    const row = sql.lastCompacted.get(id);
    let last = row ? entryOf(row) : undefined;
    for (const entry of entries) {
      const both = last && joined(last, entry);
      if (last && !both) saveCompacted(id, last);
      last = both ?? entry;
    }
    if (last) saveCompacted(id, last);
  }

  function saveCompacted(id: number, { ts, until, known, count, average, min, max, durations }: CompactedEntry) {
    sql.saveCompacted.run(id, ts, until, known, count, average ?? null, min ?? null, max ?? null, durations ? JSON.stringify(durations) : null);
  }

  /** Turns entries for hours into entries for days. One that is already for a day or more stays as it is. */
  function compactHours({ id, form }: Series, until: number) {
    const end = days.startOf(until);
    const from = sql.firstShort.get(id, end, nearlyDay)?.ts ?? undefined;
    if (from === undefined) return;
    // With those that begin before or end after these days, so that nothing is made that overlaps them.
    const hourly = sql.compactedBetween.all(id, days.startOf(from), end).map(entryOf);
    const last = hourly.at(-1)!;
    // It waits until the day in which it ends is old enough.
    const isWaiting = last.until > end && last.until - last.ts < nearlyDay;
    if (isWaiting) hourly.pop();
    const merged = [...compact(hourly, form, days, isWaiting ? last.ts : undefined)];
    // What is left beside an entry for several days is never a whole day, and is found again each time.
    if (Bun.deepEquals(merged, hourly)) return;
    for (const { ts } of hourly) sql.removeCompacted.run(id, ts);
    for (const entry of merged) saveCompacted(id, entry);
  }

  const compactPort = database.transaction((series: Series, now: number): boolean => {
    changed.add(series.id);
    const { everyEntry, eachHour, eachDay } = series.ages;
    const ageOf = (age: number) => now - age * dayLength;
    const periods = eachHour > everyEntry ? hours : eachDay > everyEntry ? days : undefined;
    const oldest = ageOf(Math.max(everyEntry, eachHour, eachDay));
    // The owner can still say that there was no gap, so one that goes on is not compacted before it is old enough to be deleted.
    const until = series.gap !== null && series.gap > oldest ? Math.min(ageOf(everyEntry), series.gap) : ageOf(everyEntry);
    if (compactEntries(series, until, periods)) return true;
    if (eachHour > everyEntry && eachDay > eachHour) compactHours(series, ageOf(eachHour));
    sql.removeCompactedBefore.run(series.id, oldest);
    return false;
  });

  function read(address: string, request: HistoryRequest, now: number): Omit<History, "recording"> {
    const { entries: latest, seconds } = request;
    const to = Math.min(request.to ?? now, now);
    // What has just been saved can have the same time as the question.
    const before = to === now ? now + 1 : to;
    const series = known.get(address);
    const most = Math.min(Math.max(Math.floor(latest ?? request.maxEntries ?? usualEntries), 1), mostEntries);
    const asked = seconds !== undefined ? now - seconds * 1000 : request.from;
    if (series === undefined) return { from: asked ?? to, to, entries: [] };
    const { id, form } = series;
    const portType = form === "event" ? "event" : "state";

    const from = latest !== undefined ? Math.max(startOfLatest(id, before, most), asked ?? -Infinity) : (asked ?? firstOf(id) ?? to);
    const compacted = sql.compactedBetween.all(id, from, to).map(entryOf);
    const earlier = latest === undefined ? sql.lastBefore.get(id, from) : null;
    // An event from before the period says nothing about it, but a gap does.
    const held = earlier && (form !== "event" || earlier.value === null) ? [earlier] : [];
    const count = sql.countBetween.get(id, from, before)!.count + compacted.length;
    if (latest !== undefined || count <= most) {
      const isCut = latest !== undefined && (sql.lastBefore.get(id, from) !== null || (sql.compactedBetween.all(id, -Infinity, from).length > 0));
      return { from, to, portType, entries: listOf([...held, ...sql.between.iterate(id, from, before, -1)], compacted, form), ...(isCut && { isCut }) };
    }
    if (form === "other") {
      const start = startOfLatest(id, before, most);
      return { from, to, portType, entries: listOf(sql.between.all(id, start, before, -1), [], form), isCut: true };
    }
    const periods = equalPeriods(from, Math.max(1, Math.ceil((to - from) / most)));
    const firstEntry = held[0]?.ts ?? sql.between.get(id, from, before, 1)?.ts ?? to;
    const rows = function* () {
      yield* held;
      yield* sql.between.iterate(id, from, before, -1);
    };
    const parts = function* (): Generator<Part> {
      yield* compacted;
      // What is compacted ends where the other entries begin. Before the first of an event, F1 has heard that it has not happened.
      const end = compacted.at(-1)?.until ?? from;
      yield* partsOf(rows(), form, form === "event" ? Math.max(from, end) : Math.max(from, Math.min(firstEntry, to), end), to);
    };
    return { from, to, portType, entries: withGaps([...compact(parts(), form, periods, to)], form) };
  }

  /** The time of the entry that is as many back from `to`. */
  function startOfLatest(id: number, to: number, count: number): number {
    const row = sql.fromLatest.get(id, to, count - 1);
    if (row) return row.ts;
    const others = sql.countBetween.get(id, -Infinity, to)!.count;
    return sql.compactedFromLatest.get(id, to, count - others - 1)?.ts ?? firstOf(id) ?? to;
  }

  function firstOf(id: number): number | undefined {
    const first = database.query<{ ts: number | null }, [number, number]>("SELECT min(ts) AS ts FROM (SELECT min(ts) AS ts FROM entries WHERE series = ? UNION ALL SELECT min(ts) FROM compacted WHERE series = ?)");
    return first.get(id, id)?.ts ?? undefined;
  }

  return {
    save,
    read,
    compactNext(now) {
      if (left.length === 0) left = [...known.values()];
      const next = left.at(-1);
      if (next === undefined) return false;
      if (!compactPort(next, now)) left.pop();
      return left.length > 0;
    },
    remove: atomic((target: string, now: number) => {
      for (const [address, series] of known) {
        if (address !== target && !address.startsWith(`${target}:`)) continue;
        changed.add(series.id);
        sql.removeBefore.run(series.id, Infinity);
        sql.removeCompactedBefore.run(series.id, Infinity);
        if (series.gap !== null) {
          delete series.last;
          setGap(series, now);
        } else if (series.last) {
          sql.add.run(series.id, now, series.last.saved);
          series.last = { ...series.last, ts: now };
        }
      }
      // Some of the space goes back to the disk at once, and the rest is used again.
      database.run("PRAGMA incremental_vacuum(5000)");
    }),
    running: (now) => void sql.setRunning.run(now),
    size() {
      const { bytes } = database.query<{ bytes: number }, []>("SELECT (page_count - freelist_count) * page_size AS bytes FROM pragma_page_count(), pragma_freelist_count(), pragma_page_size()").get()!;
      return { bytes, ports: known.size };
    },
    sizes(now, mostMs = Infinity) {
      const until = performance.now() + mostMs;
      if (toCount === undefined) {
        toCount = [...known.values()].map(({ id }) => id).filter((id) => changed.has(id) || !counted.has(id));
        changed.clear();
      }
      for (let id = toCount.pop(); id !== undefined; id = toCount.pop()) {
        const { entries, first, valueBytes } = sql.countEntries.get(id)!;
        const { compacted, firstCompacted, durationBytes } = sql.countCompacted.get(id)!;
        counted.set(id, { entries, valueBytes: valueBytes ?? 0, compacted, durationBytes: durationBytes ?? 0, ...(first !== null && { first }), ...(firstCompacted !== null && { firstCompacted }) });
        if (toCount.length > 0 && performance.now() > until) return undefined;
      }
      toCount = undefined;
      return [...known].flatMap(([address, { id, form, ages, last }]) => {
        const count = counted.get(id);
        // One that is new since the counting began is not counted yet.
        if (count === undefined || count.entries + count.compacted === 0) return [];
        const kind = kindOf(form, last === undefined || last.saved === null ? undefined : valueOf(last.saved));
        return [{ ...sizeOf(address, form, ages, count, now), ...(kind && { kind }) }];
      });
    },
    close(now) {
      sql.setRunning.run(now);
      database.close();
    },
  };
}

function valueOf(saved: number | string): unknown {
  return typeof saved === "number" ? saved : JSON.parse(saved);
}

/** The text of a record can have its fields in another order. */
function isSameValue(first: Saved, second: Saved): boolean {
  if (first === second) return true;
  return typeof first === "string" && typeof second === "string" && first.startsWith("{") && second.startsWith("{") && Bun.deepEquals(JSON.parse(first), JSON.parse(second));
}

function entryOf({ average, min, max, durations, ...period }: CompactedRow): CompactedEntry {
  return { ...period, ...(average !== null && { average, min: min!, max: max! }), ...(durations !== null && { durations: JSON.parse(durations) }) };
}

/** The entries as they are read, with what is compacted first, since it is the oldest. */
function listOf(rows: readonly Row[], compacted: readonly CompactedEntry[], form: HistoryForm): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  let gap: { ts: number; missing: true; until?: number } | undefined;
  for (const { ts, value } of rows) {
    if (value === null) entries.push((gap = { ts, missing: true }));
    else if (form !== "event" || value !== heardAgain) entries.push({ ts, value: valueOf(value) });
    else if (gap) gap.until = ts;
  }
  const first = entries[0];
  const last = compacted.at(-1);
  const isApart = form !== "event" && first !== undefined && last !== undefined && first.ts > last.until;
  return [...withGaps(compacted, form), ...(isApart ? [{ ts: last.until, missing: true } as const] : []), ...entries];
}

/** Says where nothing is known between compacted entries. Of an event, a period without an entry only means that it did not happen. */
function withGaps(entries: readonly CompactedEntry[], form: HistoryForm): HistoryEntry[] {
  if (form === "event") return [...entries];
  return entries.flatMap((entry, index): HistoryEntry[] => {
    const next = entries[index + 1];
    return next !== undefined && next.ts > entry.until ? [entry, { ts: entry.until, missing: true }] : [entry];
  });
}

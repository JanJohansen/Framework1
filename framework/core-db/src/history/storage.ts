import { Database } from "bun:sqlite";
import type { CompactedEntry, History, HistoryEntry, HistoryRequest } from "@f1/protocol";
import { compact, dayLength, days, equalPeriods, hours, joined, type HistoryForm, type Part, type Periods } from "./compacting.ts";
import { createEarlierHistory, type ToldHistory } from "./earlier-history.ts";
import type { Period } from "./periods.ts";
import { renameInHistory, type RenamedOwners } from "../renamed-owners.ts";
import { valueGroupOf, sizeOf, type PortCount, type PortSize } from "./port-size.ts";
import { heardAgain, isSameValue, savedOf, valueOf, type PolicyAges, type Row, type Saved, type Series } from "./saved-entries.ts";

export type { PolicyAges, ToldHistory };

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
  /**
   * The times in which nothing is known of these ports, that ended before `end`, and that nobody has been asked about. Those of a port come together, in the
   * order of time, and go no further back than its ages keep anything.
   */
  missing(addresses: readonly string[], end: number, now: number): MissingPeriod[];
  /** Puts in what somebody has told about a time afterwards. What is known already stays as it is, and nobody is asked about that time again. */
  fill(address: string, told: ToldHistory): void;
  /** Forgets what somebody has been asked about, so that it is asked again. */
  askAgain(): void;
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

/** A time in which nothing is known of a port. */
export interface MissingPeriod extends Period {
  readonly address: string;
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

/** Without a file, everything is in memory and is gone afterwards. `now` ends the gap in which F1 did not run. The history of renamed owners follows them. */
export function openHistoryStorage(file = ":memory:", now = Date.now(), renamed: RenamedOwners = {}): HistoryStorage {
  const database = new Database(file);
  database.run("PRAGMA busy_timeout = 5000");
  // Must come before the first table. Space that is no longer used can then be given back a little at a time.
  database.run("PRAGMA auto_vacuum = INCREMENTAL");
  database.run("PRAGMA journal_mode = WAL");
  // A power failure can lose the last moments, but never damages the file.
  database.run("PRAGMA synchronous = NORMAL");
  // In KiB. The entries of each port are together, so saving touches as many places as there are ports.
  database.run("PRAGMA cache_size = -32768");
  database.run("CREATE TABLE IF NOT EXISTS series (id INTEGER PRIMARY KEY, address TEXT NOT NULL UNIQUE, form TEXT NOT NULL, ages TEXT NOT NULL, gap INTEGER, since INTEGER)");
  database.run("CREATE TABLE IF NOT EXISTS entries (series INTEGER, ts INTEGER, seq INTEGER, value, PRIMARY KEY (series, ts, seq)) WITHOUT ROWID");
  database.run(
    `CREATE TABLE IF NOT EXISTS compacted (series INTEGER, ts INTEGER, until INTEGER, known INTEGER, count INTEGER, average REAL, min REAL, max REAL, durations TEXT,
     PRIMARY KEY (series, ts)) WITHOUT ROWID`,
  );
  const hasSince = database.query("SELECT 1 FROM pragma_table_info('series') WHERE name = 'since'").get() !== null;
  // A file from before F1 could fetch earlier history.
  if (!hasSince) database.run("ALTER TABLE series ADD COLUMN since INTEGER");
  database.run("CREATE TABLE IF NOT EXISTS running (id INTEGER PRIMARY KEY CHECK (id = 1), ts INTEGER NOT NULL)");

  renameInHistory(database, renamed);

  const compactedFields = "ts, until, known, count, average, min, max, durations";
  const sql = {
    addSeries: database.query<{ id: number }, [string, string, string]>("INSERT INTO series (address, form, ages) VALUES (?, ?, ?) RETURNING id"),
    changeSeries: database.query("UPDATE series SET form = ?, ages = ? WHERE id = ?"),
    setGap: database.query("UPDATE series SET gap = ? WHERE id = ?"),
    setSince: database.query("UPDATE series SET since = ? WHERE id = ?"),
    add: database.query("INSERT INTO entries (series, ts, seq, value) VALUES (?1, ?2, coalesce((SELECT max(seq) FROM entries WHERE series = ?1 AND ts = ?2), -1) + 1, ?3)"),
    keep: database.query("INSERT OR REPLACE INTO entries (series, ts, seq, value) VALUES (?, ?, -1, ?)"),
    remove: database.query("DELETE FROM entries WHERE series = ? AND ts = ? AND seq = ?"),
    lastKnown: database.query<Row, [number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND value IS NOT NULL ORDER BY ts DESC, seq DESC LIMIT 1"),
    lastBefore: database.query<Row, [number, number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND ts < ? ORDER BY ts DESC, seq DESC LIMIT 1"),
    between: database.query<Row, [number, number, number, number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND ts >= ? AND ts < ? ORDER BY ts, seq LIMIT ?"),
    countBetween: database.query<{ count: number }, [number, number, number]>("SELECT count(*) AS count FROM entries WHERE series = ? AND ts >= ? AND ts < ?"),
    fromLatest: database.query<{ ts: number }, [number, number, number]>(
      "SELECT ts FROM entries WHERE series = ?1 AND ts < ?2 UNION ALL SELECT ts FROM compacted WHERE series = ?1 AND ts < ?2 ORDER BY ts DESC LIMIT 1 OFFSET ?3",
    ),
    removeBefore: database.query("DELETE FROM entries WHERE series = ? AND ts < ?"),
    compactedBetween: database.query<CompactedRow, [number, number, number]>(`SELECT ${compactedFields} FROM compacted WHERE series = ? AND until > ? AND ts < ? ORDER BY ts`),
    lastCompacted: database.query<CompactedRow, [number, number]>(`SELECT ${compactedFields} FROM compacted WHERE series = ? AND ts < ? ORDER BY ts DESC LIMIT 1`),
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
    for (const { address, ages, ...series } of database.query<{ id: number; address: string; form: HistoryForm; ages: string; gap: number | null; since: number | null }, []>("SELECT * FROM series").all()) {
      const last = series.form === "event" ? undefined : sql.lastKnown.get(series.id);
      known.set(address, { ...series, ages: JSON.parse(ages), ...(last && { last: { ts: last.ts, saved: last.value } }) });
    }
  }
  readKnown();
  const earlier = createEarlierHistory({ database, add: (series, ts, value) => void sql.add.run(series, ts, value), addCompacted, setSince });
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
      if (change.op === "record") {
        record(series, change);
        continue;
      }
      if (series === undefined) continue;
      if (series.form === "event" && series.since === null) setSince(series, change.ts);
      if (change.op === "state") saveState(series, change);
      else if (change.op === "event") sql.add.run(series.id, change.ts, JSON.stringify(change.data ?? null));
      else if (change.op === "unknown") beginGap(series, change.ts);
      else if (series.gap !== null) {
        sql.add.run(series.id, Math.max(change.ts, series.gap), heardAgain);
        setGap(series, null);
      }
    }
  });
  database.transaction(() => {
    // It is not known since when F1 has heard an event that is from before F1 noted that, so what is before the first entry counts as unknown.
    if (!hasSince) for (const series of known.values()) if (series.form === "event") setSince(series, firstOf(series.id) ?? lastRunning ?? now);
    if (lastRunning !== undefined) for (const series of known.values()) beginGap(series, lastRunning);
    sql.setRunning.run(now);
  })();

  function record(series: Series | undefined, { address, form, ages }: Extract<HistoryChange, { op: "record" }>) {
    if (series === undefined) {
      known.set(address, { id: sql.addSeries.get(address, form, JSON.stringify(ages))!.id, form, ages, gap: null, since: null });
    } else if (series.form !== form || !Bun.deepEquals(series.ages, ages)) {
      Object.assign(series, { form, ages });
      sql.changeSeries.run(form, JSON.stringify(ages), series.id);
    }
  }

  function saveState(series: Series, { ts, value, now }: Extract<HistoryChange, { op: "state" }>) {
    if (value === undefined || value === null) return beginGap(series, ts);
    const { last, gap } = series;
    const saved = savedOf(value);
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

  function setSince(series: Series, since: number) {
    series.since = since;
    sql.setSince.run(since, series.id);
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
    const start = periods.startOf(first.ts);
    // There are some when they were told about afterwards, or when the ages of the policy have been changed.
    const between = sql.compactedBetween.all(id, start, border).map(entryOf);
    for (const { ts } of between) sql.removeCompacted.run(id, ts);
    addCompacted(id, compact(merged(partsOf(rows, form, form === "event" ? start : first.ts, border), between), form, periods));
    sql.removeBefore.run(id, border);
    const held = rows.at(-1)!.value;
    if (form !== "event" || held === null) keepAt(id, border, held);
    return isMore;
  }

  /** Keeps what held when everything before the time was removed. An event does not hold, but a gap does. */
  function keepAt(id: number, ts: number, value: Saved) {
    sql.keep.run(id, ts, value);
  }

  /** Saves entries for a time that has none. One that only goes on like the one before becomes a part of it. */
  function addCompacted(id: number, entries: Iterable<CompactedEntry>) {
    let last: CompactedEntry | undefined;
    for (const entry of entries) {
      if (last === undefined) {
        const row = sql.lastCompacted.get(id, entry.ts);
        last = row ? entryOf(row) : undefined;
      }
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
    // What is compacted usually ends where the other entries begin. Before the first of an event, F1 has heard that it has not happened.
    const end = compacted.findLast(({ until }) => until <= firstEntry)?.until ?? from;
    const parts = partsOf(rows(), form, form === "event" ? Math.max(from, end) : Math.max(from, Math.min(firstEntry, to), end), to);
    return { from, to, portType, entries: withGaps([...compact(merged(parts, compacted), form, periods, to)], form) };
  }

  /** The time of the entry that is as many back from `to`. */
  function startOfLatest(id: number, to: number, count: number): number {
    return sql.fromLatest.get(id, to, count - 1)?.ts ?? firstOf(id) ?? to;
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
        if (series.since !== null) setSince(series, now);
        // It would otherwise come back by itself.
        earlier.settle(series, now);
      }
      // Some of the space goes back to the disk at once, and the rest is used again.
      database.run("PRAGMA incremental_vacuum(5000)");
    }),
    missing: (addresses, end, now) => addresses.flatMap((address) => {
      const series = known.get(address);
      return series ? earlier.missing(series, end, now).map((period) => ({ address, ...period })) : [];
    }),
    fill: atomic((address: string, told: ToldHistory) => {
      const series = known.get(address);
      if (series === undefined) return;
      changed.add(series.id);
      earlier.fill(series, told);
    }),
    askAgain: () => earlier.askAgain(),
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
        const valueGroup = valueGroupOf(form, last === undefined || last.saved === null ? undefined : valueOf(last.saved));
        return [{ ...sizeOf(address, form, ages, count, now), ...(valueGroup && { valueGroup }) }];
      });
    },
    close(now) {
      sql.setRunning.run(now);
      database.close();
    },
  };
}

function entryOf({ average, min, max, durations, ...period }: CompactedRow): CompactedEntry {
  return { ...period, ...(average !== null && { average, min: min!, max: max! }), ...(durations !== null && { durations: JSON.parse(durations) }) };
}

/** Puts the parts of what is compacted between the others, in the order of time. The two never say something about the same time. */
function* merged(parts: Iterable<Part>, compacted: readonly CompactedEntry[]): Generator<Part> {
  let next = 0;
  for (const part of parts) {
    const from = "at" in part ? part.at : "from" in part ? part.from : part.ts;
    while (next < compacted.length && compacted[next]!.ts <= from) yield compacted[next++]!;
    yield part;
  }
  yield* compacted.slice(next);
}

/** The entries as they are read. A gap between those that are not compacted is known where a compacted one is. */
function listOf(rows: readonly Row[], compacted: readonly CompactedEntry[], form: HistoryForm): HistoryEntry[] {
  if (form === "event") return [...compacted, ...eventsOf(rows)];
  const entries: HistoryEntry[] = [];
  /** Since when nothing is known. */
  let gap: number | undefined;
  let next = 0;
  const addCompactedTo = (end: number) => {
    for (; next < compacted.length && compacted[next]!.ts <= end; next++) {
      const entry = compacted[next]!;
      if (gap !== undefined && gap < entry.ts) entries.push({ ts: gap, missing: true });
      entries.push(entry);
      gap = entry.until;
    }
  };
  for (const { ts, value } of rows) {
    addCompactedTo(value === null ? ts - 1 : ts);
    if (value === null) {
      gap ??= ts;
      continue;
    }
    // Where a compacted entry ends and this one begins, there is nothing in between.
    if (gap !== undefined && (gap < ts || entries.length === 0 || !("until" in entries.at(-1)!))) entries.push({ ts: gap, missing: true });
    entries.push({ ts, value: valueOf(value) });
    gap = undefined;
  }
  const isMarked = rows.at(-1)?.value === null;
  addCompactedTo(Infinity);
  if (gap !== undefined && isMarked) entries.push({ ts: gap, missing: true });
  return entries;
}

function eventsOf(rows: readonly Row[]): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  let gap: { ts: number; missing: true; until?: number } | undefined;
  for (const { ts, value } of rows) {
    if (value === null) entries.push((gap = { ts, missing: true }));
    else if (value !== heardAgain) entries.push({ ts, value: valueOf(value) });
    else if (gap) gap.until = ts;
  }
  return entries;
}

/** Says where nothing is known between compacted entries. Of an event, a period without an entry only means that it did not happen. */
function withGaps(entries: readonly CompactedEntry[], form: HistoryForm): HistoryEntry[] {
  if (form === "event") return [...entries];
  return entries.flatMap((entry, index): HistoryEntry[] => {
    const next = entries[index + 1];
    return next !== undefined && next.ts > entry.until ? [entry, { ts: entry.until, missing: true }] : [entry];
  });
}

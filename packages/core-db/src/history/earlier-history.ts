import type { Database } from "bun:sqlite";
import type { CompactedEntry, HistoryEntry } from "@f1/protocol";
import { dayLength } from "./compacting.ts";
import { within, without, type Period } from "./periods.ts";
import { heardAgain, isSameValue, savedOf, type Row, type Saved, type Series } from "./saved-entries.ts";

/**
 * What F1 does not know of a port, and what somebody else, such as Home Assistant, tells about it afterwards. It works in the file of the
 * history storage, which makes it with `createEarlierHistory`.
 *
 * The entries that are not compacted tell by themselves when nothing is known. A compacted entry can lie in such a time, and then the time is known after all.
 * So those that are not compacted never have to be divided when a compacted one is put between them.
 */
export interface EarlierHistory {
  /**
   * The times in which nothing is known, that have ended at `end`, and that nobody has been asked about. No further back than the ages of the port keep anything.
   */
  missing(series: Series, end: number, now: number): Period[];
  /** Puts in what is told about a time, where nothing is known. Nobody is asked about that time again. */
  fill(series: Series, told: ToldHistory): void;
  /** Nobody is to be asked about anything before this time. */
  settle(series: Series, until: number): void;
  /** Forgets what has been asked about, for all ports. */
  askAgain(): void;
}

/** What is told about a time. A state is unknown before its first entry. An event has only happened as the entries say, except where one of them is `missing`. */
export interface ToldHistory extends Period {
  readonly entries: readonly HistoryEntry[];
}

export interface EarlierHistoryOptions {
  database: Database;
  add(series: number, ts: number, value: Saved): void;
  addCompacted(series: number, entries: Iterable<CompactedEntry>): void;
  /** Since when F1 has heard an event. */
  setSince(series: Series, since: number): void;
}

/** What is known without asking is looked through again each time, so it is noted when it has become this long. */
const notedAfter = 3_600_000;

export function createEarlierHistory({ database, add, addCompacted, setSince }: EarlierHistoryOptions): EarlierHistory {
  // The times that nobody has to be asked about: they are known, or somebody has been asked.
  database.run("CREATE TABLE IF NOT EXISTS settled (series INTEGER, ts INTEGER, until INTEGER, PRIMARY KEY (series, ts)) WITHOUT ROWID");
  // Gaps are few, and are found without going through all entries.
  database.run("CREATE INDEX IF NOT EXISTS gaps ON entries (series, ts, seq) WHERE value IS NULL");
  const sql = {
    settled: database.query<Period, [number, number, number]>('SELECT ts AS "from", until AS "to" FROM settled WHERE series = ? AND until >= ? AND ts <= ? ORDER BY ts'),
    unsettle: database.query("DELETE FROM settled WHERE series = ? AND until >= ? AND ts <= ?"),
    settle: database.query("INSERT INTO settled (series, ts, until) VALUES (?, ?, ?)"),
    lastUpTo: database.query<Row, [number, number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND ts <= ? ORDER BY ts DESC, seq DESC LIMIT 1"),
    lastBefore: database.query<Row, [number, number, number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND (ts, seq) < (?, ?) ORDER BY ts DESC, seq DESC LIMIT 1"),
    firstFrom: database.query<Row, [number, number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND ts >= ? ORDER BY ts, seq LIMIT 1"),
    knownAfter: database.query<{ ts: number }, [number, number, number]>("SELECT ts FROM entries WHERE series = ? AND (ts, seq) > (?, ?) AND value IS NOT NULL ORDER BY ts, seq LIMIT 1"),
    heardAfter: database.query<{ ts: number }, [number, number, number]>(`SELECT ts FROM entries WHERE series = ? AND (ts, seq) > (?, ?) AND value = '${heardAgain}' ORDER BY ts, seq LIMIT 1`),
    gaps: database.query<Row, [number, number, number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND value IS NULL AND ts > ? AND ts <= ? ORDER BY ts, seq"),
    gapUpTo: database.query<Row, [number, number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND value IS NULL AND ts <= ? ORDER BY ts DESC, seq DESC LIMIT 1"),
    compacted: database.query<Period, [number, number, number]>('SELECT ts AS "from", until AS "to" FROM compacted WHERE series = ? AND until > ? AND ts < ? ORDER BY ts'),
    remove: database.query("DELETE FROM entries WHERE series = ? AND ts = ? AND seq = ?"),
    removeHeard: database.query(`DELETE FROM entries WHERE series = ? AND ts = ? AND value = '${heardAgain}'`),
    removeGap: database.query("DELETE FROM entries WHERE series = ? AND ts = ? AND value IS NULL"),
    hasEvent: database.query<{ ts: number }, [number, number, Saved]>("SELECT ts FROM entries WHERE series = ? AND ts = ? AND value = ?"),
    lastKnown: database.query<Row, [number]>("SELECT ts, seq, value FROM entries WHERE series = ? AND value IS NOT NULL ORDER BY ts DESC, seq DESC LIMIT 1"),
  };

  function settle({ id }: Series, { from, to }: Period) {
    if (from >= to) return;
    const touching = sql.settled.all(id, from, to);
    sql.unsettle.run(id, from, to);
    sql.settle.run(id, Math.min(from, ...touching.map((period) => period.from)), Math.max(to, ...touching.map((period) => period.to)));
  }

  /**
   * The times within a period in which nothing is known. One that goes on has no end, and is `open` from its start: nobody can tell yet what it will be, since the
   * owner can still say that there was no gap.
   */
  function unknownIn(series: Series, period: Period): { ended: Period[]; open: number } {
    const all = series.form === "event" ? gapsOfEvent(series, period) : gapsOfState(series, period);
    const open = Math.min(Infinity, ...all.filter(({ to }) => to === Infinity).map(({ from }) => from));
    const ended = all.filter(({ to }) => to < Infinity);
    return { ended: ended.length === 0 ? ended : without(within(ended, period), sql.compacted.all(series.id, period.from, period.to)), open };
  }

  function gapsOfState({ id, gap }: Series, { from, to }: Period): Period[] {
    const held = sql.lastUpTo.get(id, from);
    const beginning = held === null ? [{ ts: from, seq: -2 }] : held.value === null ? [held] : [];
    // Without any value, the gap that goes on has no entry of its own.
    return [...beginning, ...sql.gaps.all(id, from, to)].flatMap(({ ts, seq }): Period[] => {
      const known = sql.knownAfter.get(id, ts, seq);
      if (known) return [{ from: ts, to: known.ts }];
      return gap === null || ts >= gap ? [{ from: ts, to: Infinity }] : [{ from: ts, to: gap }, { from: gap, to: Infinity }];
    });
  }

  function gapsOfEvent({ id, since }: Series, { from, to }: Period): Period[] {
    if (since === null) return [{ from, to: Infinity }];
    const held = sql.gapUpTo.get(id, from);
    const gaps = [...(held ? [held] : []), ...sql.gaps.all(id, from, to)].map(({ ts, seq }) => ({ from: ts, to: sql.heardAfter.get(id, ts, seq)?.ts ?? Infinity }));
    return [...(from < since ? [{ from, to: since }] : []), ...gaps];
  }

  function fillState(series: Series, { from, to }: Period, entries: readonly HistoryEntry[]) {
    const { id } = series;
    const mark = sql.lastUpTo.get(id, from);
    const before = mark?.value === null && mark.ts === from ? sql.lastBefore.get(id, mark.ts, mark.seq) : null;
    /** What the state is at the point that has been reached. `undefined` when it is not known. */
    let current: Exclude<Saved, null> | undefined;
    const compacted: CompactedEntry[] = [];
    let compactedTo = from;

    for (const entry of entries) {
      if (entry.ts >= to) break;
      if ("known" in entry) {
        // One that is partly about a time that is known cannot be divided.
        if (entry.ts < compactedTo || entry.until > to || !fits(entry, series.form)) continue;
        lose(entry.ts);
        compacted.push(entry);
        compactedTo = entry.until;
      } else if ("missing" in entry || entry.value === null) lose(Math.max(entry.ts, from));
      else {
        const ts = Math.max(entry.ts, compactedTo);
        const saved = savedOf(entry.value);
        if (current !== undefined && isSameValue(current, saved)) continue;
        if (ts === from && current === undefined && mark?.value === null && mark.ts === from) {
          sql.remove.run(id, mark.ts, mark.seq);
          // It has been the same since before the gap.
          if (before && before.value !== null && isSameValue(before.value, saved)) {
            current = saved;
            continue;
          }
        }
        add(id, ts, saved);
        current = saved;
      }
    }
    addCompacted(id, compacted);

    if (current !== undefined) {
      const next = sql.firstFrom.get(id, to);
      if (next === null || next.ts > to) add(id, to, null);
      // F1 has it as new only because it did not know what was before.
      else if (next.value !== null && isSameValue(next.value, current)) sql.remove.run(id, next.ts, next.seq);
    }
    const last = sql.lastKnown.get(id);
    if (last && last.value !== null) series.last = { ts: last.ts, saved: last.value };

    function lose(ts: number) {
      if (current !== undefined) add(id, ts, null);
      current = undefined;
    }
  }

  function fillEvent(series: Series, { from, to }: Period, entries: readonly HistoryEntry[]) {
    const { id } = series;
    const missing = entries.flatMap((entry, index) => ("missing" in entry || "known" in entry ? [{ from: entry.ts, to: entry.until ?? entries[index + 1]?.ts ?? to }] : []));
    // The time before F1 heard the event becomes a gap like any other, as far back as something is told.
    if (series.since !== null && from < series.since) {
      add(id, from, null);
      add(id, series.since, heardAgain);
      setSince(series, from);
    }
    const mark = sql.gapUpTo.get(id, from)!;
    const gap = { from: mark.ts, to: sql.heardAfter.get(id, mark.ts, mark.seq)!.ts };
    sql.removeGap.run(id, gap.from);
    sql.removeHeard.run(id, gap.to);
    const known = without([{ from, to }], missing);
    for (const left of without([gap], known)) {
      add(id, left.from, null);
      add(id, left.to, heardAgain);
    }
    // Those of the same time that are told together are different ones.
    const isNew = new Map<string, boolean>();
    for (const entry of entries) {
      if (!("value" in entry) || entry.ts < from || entry.ts >= to) continue;
      const saved = JSON.stringify(entry.value ?? null);
      if (isNew.getOrInsertComputed(`${entry.ts} ${saved}`, () => sql.hasEvent.get(id, entry.ts, saved) === null)) add(id, entry.ts, saved);
    }
  }

  return {
    missing(series, end, now) {
      const { everyEntry, eachHour, eachDay } = series.ages;
      const oldest = now - Math.max(everyEntry, eachHour, eachDay) * dayLength;
      const left = oldest < end ? without([{ from: oldest, to: end }], sql.settled.all(series.id, oldest, end)) : [];
      return left.flatMap((period) => {
        const { ended, open } = unknownIn(series, period);
        // One that ends later than `end` has been cut off, and waits until all of it can be asked about.
        const waiting = Math.min(open, ...ended.filter(({ to }) => to === end && !isKnownFrom(series, end)).map(({ from }) => from));
        const missing = ended.filter(({ from }) => from < waiting);
        if (missing.length === 0 && Math.min(waiting, period.to) - period.from > notedAfter) settle(series, { from: period.from, to: Math.min(waiting, period.to) });
        return missing;
      });
    },

    fill(series, { from, to, entries }) {
      const told = lastFrom(entries, from, series.form === "event");
      for (const period of unknownIn(series, { from, to }).ended) {
        if (series.form === "event") fillEvent(series, period, told);
        else fillState(series, period, lastFrom(told, period.from, false));
      }
      settle(series, { from, to });
    },

    settle(series, until) {
      sql.unsettle.run(series.id, -Infinity, Infinity);
      settle(series, { from: 0, to: until });
    },

    askAgain: () => void database.run("DELETE FROM settled"),
  };

  /** Whether something is known at exactly this time, so that a gap before it ends there. */
  function isKnownFrom({ id, form, gap, since }: Series, ts: number): boolean {
    if (gap === ts || (form === "event" && since === ts)) return true;
    const next = form === "event" ? sql.heardAfter.get(id, ts, -2) : sql.knownAfter.get(id, ts, -2);
    return next?.ts === ts;
  }
}

/** Whether a compacted entry is about such values. Texts and other values cannot be compacted, and events are not told about like that. */
function fits({ average, durations }: CompactedEntry, form: Series["form"]): boolean {
  return form === "number" ? average !== undefined : form === "choice" && durations !== undefined;
}

/** Without the entries that say nothing about what is from this time on. The last one before it says how a state was then. */
function lastFrom(entries: readonly HistoryEntry[], from: number, isEvent: boolean): readonly HistoryEntry[] {
  if (isEvent) return entries;
  const first = entries.findLastIndex(({ ts }) => ts <= from);
  return first <= 0 ? entries : entries.slice(first);
}

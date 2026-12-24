import type { CompactedEntry } from "@f1/protocol";

/**
 * How the values of a port can be compacted. Only a number has an average, and only true and false and choices are few enough to count the
 * time of each. Everything else can only be kept or deleted.
 */
export type HistoryForm = "number" | "choice" | "event" | "other";

/** One thing that is known about a port. They come in the order of time. */
export type Part =
  /** The state had this value. For an event, `value` is left out, and it only says that F1 could hear it. */
  | { readonly from: number; readonly to: number; readonly value?: unknown }
  /** The state changed, or the event happened. */
  | { readonly at: number }
  | CompactedEntry;

/** Divides time into periods, such as hours or days. */
export interface Periods {
  startOf(ts: number): number;
  /** When the period that begins at `start` ends. */
  endOf(start: number): number;
}

const hourLength = 3_600_000;
export const dayLength = 24 * hourLength;

export const hours: Periods = {
  startOf: (ts) => Math.floor(ts / hourLength) * hourLength,
  endOf: (start) => start + hourLength,
};

/** From midnight to midnight where the server is. A day has 23 or 25 hours when the clocks change. */
export const days: Periods = {
  startOf: (ts) => new Date(ts).setHours(0, 0, 0, 0),
  endOf(start) {
    const date = new Date(start);
    return date.setDate(date.getDate() + 1);
  },
};

/** Equal periods from a moment, such as those of a graph. */
export function equalPeriods(from: number, length: number): Periods {
  return { startOf: (ts) => from + Math.floor((ts - from) / length) * length, endOf: (start) => start + length };
}

/** What has been added up for the period that is worked on. */
interface Sum {
  readonly ts: number;
  until: number;
  known: number;
  count: number;
  /** The sum of each number times how long it lasted. */
  area: number;
  min: number;
  max: number;
  /** How long each value lasted, by the value as text. */
  readonly durations: Map<string, number>;
}

/**
 * Turns what is known about a port into one entry for each period. Nothing is said about a period in which nothing is known, or no event
 * happened. A value that lasts for several whole periods gives one entry for all of them. An entry that already stands for a whole
 * period or more is passed on as it is. `end` is where the last period is cut off.
 */
export function* compact(parts: Iterable<Part>, form: HistoryForm, periods: Periods, end = Infinity): Generator<CompactedEntry> {
  let sum: Sum | undefined;
  /** Where the entry before ends, which can be inside a period. */
  let after = -Infinity;

  function* finish() {
    if (sum && (form === "event" ? sum.count > 0 : sum.known > 0)) yield entryOf(sum, form, end);
    if (sum) after = Math.max(after, sum.until);
    sum = undefined;
  }

  function* sumAt(ts: number): Generator<CompactedEntry, Sum> {
    if (sum && ts < sum.until) return sum;
    yield* finish();
    const start = periods.startOf(ts);
    return (sum = { ts: Math.max(start, after), until: periods.endOf(start), known: 0, count: 0, area: 0, min: Infinity, max: -Infinity, durations: new Map() });
  }

  for (const part of parts) {
    if ("at" in part) {
      (yield* sumAt(part.at)).count++;
    } else if ("until" in part) {
      const start = periods.startOf(part.ts);
      if (part.until - part.ts >= periods.endOf(start) - start) {
        // It can begin inside the period, which then ends there.
        if (sum) sum.until = Math.min(sum.until, part.ts);
        yield* finish();
        yield part;
        after = part.until;
        continue;
      }
      const current = yield* sumAt(part.ts);
      current.until = Math.max(current.until, part.until);
      addEntry(current, part);
    } else {
      for (let from = part.from; from < part.to; ) {
        const current = yield* sumAt(from);
        const lastStart = periods.startOf(part.to);
        if (current.known === 0 && from === current.ts && lastStart > current.until) current.until = lastStart;
        const to = Math.min(part.to, current.until);
        addValue(current, form, part.value, to - from);
        from = to;
      }
    }
  }
  yield* finish();
}

function addValue(sum: Sum, form: HistoryForm, value: unknown, duration: number): void {
  if (form === "number") {
    if (typeof value !== "number") return;
    sum.area += value * duration;
    sum.min = Math.min(sum.min, value);
    sum.max = Math.max(sum.max, value);
  } else if (form === "choice") {
    const text = JSON.stringify(value);
    sum.durations.set(text, (sum.durations.get(text) ?? 0) + duration);
  }
  sum.known += duration;
}

function addEntry(sum: Sum, { known, count, average, min, max, durations = [] }: CompactedEntry): void {
  sum.known += known;
  sum.count += count;
  if (average !== undefined) sum.area += average * known;
  if (min !== undefined) sum.min = Math.min(sum.min, min);
  if (max !== undefined) sum.max = Math.max(sum.max, max);
  for (const { value, duration } of durations) {
    const text = JSON.stringify(value);
    sum.durations.set(text, (sum.durations.get(text) ?? 0) + duration);
  }
}

function entryOf({ ts, until, known, count, area, min, max, durations }: Sum, form: HistoryForm, end: number): CompactedEntry {
  const period = { ts, until: Math.min(until, end), known, count };
  // Adding and dividing can give a little more or less than any of the numbers.
  if (form === "number") return { ...period, average: Math.min(max, Math.max(min, area / known)), min, max };
  if (form === "choice") return { ...period, durations: [...durations].map(([text, duration]) => ({ value: JSON.parse(text), duration })) };
  return period;
}

/**
 * One entry for both, if the value was the same all through the first and the second, and there is nothing between them. `undefined` if they
 * have to stay apart.
 */
export function joined(first: CompactedEntry, second: CompactedEntry): CompactedEntry | undefined {
  const isConstant = ({ ts, until, known, min, max, durations }: CompactedEntry) => known === until - ts && min === max && (durations === undefined || durations.length === 1);
  if (first.until !== second.ts || second.count > 0 || !isConstant(first) || !isConstant(second)) return undefined;
  if (first.min !== second.min || !Bun.deepEquals(first.durations?.[0]?.value, second.durations?.[0]?.value)) return undefined;
  const known = first.known + second.known;
  return { ...first, until: second.until, known, ...(first.durations && { durations: [{ value: first.durations[0]!.value, duration: known }] }) };
}

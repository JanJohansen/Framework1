/**
 * What turns the history of an output into something that can be drawn: the times that each value lasted, those in which nothing is known, and the texts
 * for them. The Explorer and the graph in a flow both use it, so that they never disagree about what happened.
 */
import type { CompactedEntry, HistoryEntry } from "@f1/protocol";

/** A time in which something is known of the output: one value that lasted, or a compacted entry, which stands for everything in it. */
export type Span = { readonly from: number; readonly to: number } & ({ readonly value: unknown } | { readonly compacted: CompactedEntry });

/** The entries of a state as the times that they lasted, cut off at both ends of the period. The last value lasts until `to`. */
export function spansOf(entries: readonly HistoryEntry[], from: number, to: number): Span[] {
  return entries.flatMap((entry, index): Span[] => {
    if ("missing" in entry) return [];
    const end = "until" in entry ? entry.until : (entries[index + 1]?.ts ?? to);
    const time = { from: Math.max(entry.ts, from), to: Math.min(end, to) };
    if (time.to <= time.from) return [];
    return [{ ...time, ...("until" in entry ? { compacted: entry } : { value: entry.value }) }];
  });
}

export interface Period {
  readonly from: number;
  readonly to: number;
}

/** The times that no span covers. */
export function unknownIn(spans: readonly Span[], from: number, to: number): Period[] {
  const unknown: Period[] = [];
  let known = from;
  for (const span of spans) {
    if (span.from > known) unknown.push({ from: known, to: span.from });
    known = Math.max(known, span.to);
  }
  if (known < to) unknown.push({ from: known, to });
  return unknown;
}

/** The spans that follow each other without anything unknown in between, which a graph draws as one line. */
export function linesOf(spans: readonly Span[]): Span[][] {
  const lines: Span[][] = [];
  for (const span of spans) {
    const line = lines.at(-1);
    if (line?.at(-1)?.to === span.from) line.push(span);
    else lines.push([span]);
  }
  return lines;
}

export interface Statistics {
  readonly min: number;
  /** Counts how long each number lasted. */
  readonly average: number;
  readonly max: number;
}

/** What the numbers of a span are. For a single value, all three are the same. `undefined` for anything that is no number. */
export function numbersOf(span: Span): Statistics | undefined {
  if ("value" in span) return typeof span.value === "number" ? { min: span.value, average: span.value, max: span.value } : undefined;
  const { average, min, max } = span.compacted;
  return average === undefined ? undefined : { average, min: min ?? average, max: max ?? average };
}

/** `undefined` when there are no numbers. */
export function statisticsOf(spans: readonly Span[]): Statistics | undefined {
  let [min, max, area, known] = [Infinity, -Infinity, 0, 0];
  for (const span of spans) {
    const numbers = numbersOf(span);
    if (!numbers) continue;
    const duration = knownIn(span);
    min = Math.min(min, numbers.min);
    max = Math.max(max, numbers.max);
    area += numbers.average * duration;
    known += duration;
  }
  return known === 0 ? undefined : { min, average: area / known, max };
}

/** For how long the value was known. A compacted entry that is partly outside the period counts with the part that is inside. */
function knownIn(span: Span): number {
  return "value" in span ? span.to - span.from : span.compacted.known * shareOf(span, span.compacted);
}

function shareOf({ from, to }: Period, { ts, until }: CompactedEntry): number {
  return (to - from) / (until - ts);
}

export interface ValueTime {
  readonly value: unknown;
  readonly duration: number;
}

/** How long each value lasted in a span. There are several when it is compacted. */
export function valuesOf(span: Span): readonly ValueTime[] {
  if ("value" in span) return [{ value: span.value, duration: span.to - span.from }];
  const share = shareOf(span, span.compacted);
  return (span.compacted.durations ?? []).map(({ value, duration }) => ({ value, duration: duration * share }));
}

/** How long each value lasted in all, in the order in which they first were there. */
export function timesOf(spans: readonly Span[]): ValueTime[] {
  const durations = new Map<unknown, number>();
  for (const { value, duration } of spans.flatMap(valuesOf)) durations.set(value, (durations.get(value) ?? 0) + duration);
  return [...durations].map(([value, duration]) => ({ value, duration }));
}

const hourLength = 3_600_000;
const dayLength = 24 * hourLength;
const units = [
  { length: dayLength, name: (count: number) => (count === 1 ? "day" : "days") },
  { length: hourLength, name: () => "h" },
  { length: 60_000, name: () => "min" },
  { length: 1000, name: () => "s" },
];

/** A length of time with its two largest units, such as "5 min 3 s". */
export function durationText(milliseconds: number): string {
  if (milliseconds < 1000) return "under 1 s";
  const largest = units.findIndex(({ length }) => milliseconds >= length);
  const smallest = units[Math.min(largest + 1, units.length - 1)]!;
  const rounded = Math.round(milliseconds / smallest.length) * smallest.length;
  // Rounding can reach the next unit.
  const first = units.findIndex(({ length }) => rounded >= length);
  let rest = rounded;
  return units
    .slice(first, first + 2)
    .flatMap(({ length, name }) => {
      const count = Math.floor(rest / length);
      rest -= count * length;
      return count === 0 ? [] : [`${count} ${name(count)}`];
    })
    .join(" ");
}

/** What a mark on the axis of time is called. `locale` is that of the browser when it is left out. */
export function tickText(time: Date, locale?: string): string {
  if (time.getHours() !== 0 || time.getMinutes() !== 0) return time.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  if (time.getMonth() === 0 && time.getDate() === 1) return String(time.getFullYear());
  return time.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

/** How many decimals the numbers need, but not more than 3, since a computer often has an error far behind the point. */
export function decimalsOf(numbers: readonly number[]): number {
  return Math.max(0, ...numbers.map((number) => /\.(\d+)$/.exec(String(Number(number.toFixed(3))))?.[1]!.length ?? 0));
}

export function numberText(number: number, decimals: number): string {
  return String(Number(number.toFixed(decimals)));
}

import type { CompactedEntry, History, HistoryEntry } from "@f1/sdk";
import type { PortLine } from "./object-details.ts";

/** How much time the history window shows. */
export type HistoryRange = "hour" | "day" | "week" | "month" | "year";

/** What the history window shows, which is a part of the web address, see `location.ts`. */
export interface HistoryPlace {
  /** The ID of the output. */
  readonly port: string;
  readonly range: HistoryRange;
  /** When the period ends, in milliseconds since 1970 in UTC. Without it, it is now, and the window follows what happens. */
  readonly to?: number;
}

const hourLength = 3_600_000;
const dayLength = 24 * hourLength;

/** In the order of the buttons. A month and a year always have the same length, so that two of them can be compared. */
export const rangeLengths: Readonly<Record<HistoryRange, number>> = {
  hour: hourLength,
  day: dayLength,
  week: 7 * dayLength,
  month: 30 * dayLength,
  year: 365 * dayLength,
};

export function periodOf({ range, to }: HistoryPlace, now: number): { from: number; to: number } {
  const end = to ?? now;
  return { from: end - rangeLengths[range], to: end };
}

/** The period before the one that is shown. */
export function earlierThan(place: HistoryPlace, now: number): HistoryPlace {
  return { ...place, to: (place.to ?? now) - rangeLengths[place.range] };
}

/** The period after the one that is shown. When it would end later than now, it ends now and follows what happens. */
export function laterThan({ port, range, to }: HistoryPlace, now: number): HistoryPlace {
  const next = (to ?? now) + rangeLengths[range];
  return { port, range, ...(next < now && { to: next }) };
}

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

/** How many colours the page has for things that must be told apart. */
const colourCount = 8;

/**
 * The colour of each value in a band. A choice keeps its colour whatever the period has, which is why it comes from its place among
 * `choices`, all that the output can be. When those are more than there are colours, the ones that occur have them. A ninth and the rest share a
 * quiet one, and are told apart by their names.
 */
export function coloursOf(choices: readonly unknown[], occurring: readonly unknown[]): Map<unknown, string> {
  const others = occurring.filter((value) => !choices.includes(value));
  const inOrder = [...choices, ...others];
  const coloured = inOrder.length > colourCount ? inOrder.filter((value) => occurring.includes(value)) : inOrder;
  return new Map(
    occurring.map((value) => {
      if (value === true) return [value, "var(--f1-state)"];
      if (value === false) return [value, "var(--f1-raised)"];
      const place = coloured.indexOf(value);
      return [value, place < colourCount ? `var(--f1-series-${place + 1})` : "var(--f1-border)"];
    }),
  );
}

/** What F1 says instead of a policy when an output is not recorded, and what an administrator chooses for it. */
export const notRecorded = "off";

/** Numbers are a graph, true and false and choices a band, and everything else a list. */
export type HistoryLook = "graph" | "band" | "list";

const lookByType: Readonly<Record<string, HistoryLook>> = { "number@1": "graph", "boolean@1": "band", "enum@1": "band" };

/** The value type decides it, or otherwise the entries, such as when the object is gone or the value type is one that a plugin has made. */
export function lookOf({ isEvent, valueType }: { readonly isEvent: boolean; readonly valueType?: unknown }, entries: readonly HistoryEntry[]): HistoryLook {
  if (isEvent) return "list";
  const name = typeof valueType === "object" && valueType !== null && "type" in valueType ? valueType.type : valueType;
  const described = lookByType[String(name)];
  if (described) return described;
  const known = entries.flatMap((entry) => ("missing" in entry ? [] : [entry]));
  const isAll = (condition: (entry: { value?: unknown; average?: number; durations?: unknown }) => boolean) => known.length > 0 && known.every((entry) => condition(entry));
  if (isAll(({ value, average }) => typeof value === "number" || average !== undefined)) return "graph";
  return isAll(({ value, durations }) => typeof value === "boolean" || durations !== undefined) ? "band" : "list";
}

/** What the history needs to know about the output. */
export type HistoryPort = Pick<PortLine, "name" | "label" | "isEvent" | "valueType" | "choices" | "unit" | "recording">;

/** What is drawn of the history of an output in a period. */
export interface Picture {
  readonly look: HistoryLook;
  readonly isEvent: boolean;
  /** How long each value lasted. There are none for an event. */
  readonly spans: readonly Span[];
  /** The same for a table, with the latest first and with the periods that nothing is known of. */
  readonly rows: readonly (Span | Period)[];
  /** Whether there is something to show. */
  readonly hasContent: boolean;
}

/** `shown` is left out until there is an answer. */
export function pictureOf(port: Pick<HistoryPort, "isEvent" | "valueType">, shown: (Period & { readonly history: History }) | undefined): Picture {
  // The history says it too, since there can be history of an output that nobody describes any more.
  const isEvent = port.isEvent || shown?.history.portType === "event";
  const look = lookOf({ ...port, isEvent }, shown?.history.entries ?? []);
  if (!shown) return { look, isEvent, spans: [], rows: [], hasContent: false };
  const { history, from, to } = shown;
  const spans = isEvent ? [] : spansOf(history.entries, from, to);
  const rows = isEvent ? happeningsOf(history.entries, from, to) : rowsOf(spans, unknownIn(spans, from, to));
  const known = rows.filter((row) => "value" in row || "compacted" in row);
  // What is not recorded has only its latest value, and a graph of that is of use only when it has lasted for a good part of the period.
  const isOnlyLatest = history.recording === notRecorded && !isEvent && known.length <= 1;
  const hasContent = known.some((row) => !isOnlyLatest || row.to - row.from > (to - from) / 20);
  return { look, isEvent, spans, rows, hasContent };
}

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

/** The rows of the table, with the latest first. One without a value is a time in which nothing is known. */
export function rowsOf(spans: readonly Span[], unknown: readonly Period[]): (Span | Period)[] {
  return [...spans, ...unknown].sort((first, second) => second.from - first.from);
}

/**
 * The entries of an event in the period, with the latest first. One that has happened has the same time at both ends, a compacted entry stands for
 * several, and one without a value is a time in which F1 could not hear it.
 */
export function happeningsOf(entries: readonly HistoryEntry[], from: number, to: number): (Span | Period)[] {
  return entries
    .map((entry): Span | Period => {
      if ("missing" in entry) return { from: entry.ts, to: entry.until ?? to };
      return "until" in entry ? { from: entry.ts, to: entry.until, compacted: entry } : { from: entry.ts, to: entry.ts, value: entry.value };
    })
    .filter((happening) => happening.to >= from && happening.from <= to)
    .reverse();
}

type Place = (value: number) => number;
const rounded = (value: number) => Math.round(value * 100) / 100;

/** One line of a graph as a path of SVG. A value holds until the next, so it has steps and no slopes. */
export function stepsOf(line: readonly Span[], valueOf: (numbers: Statistics) => number, x: Place, y: Place): string {
  return line.map((span, index) => `${index === 0 ? `M${rounded(x(span.from))} ` : "V"}${rounded(y(valueOf(numbersOf(span)!)))}H${rounded(x(span.to))}`).join("");
}

/** The area between the lowest and the highest numbers of a line. */
export function rangeOf(line: readonly Span[], x: Place, y: Place): string {
  const back = line.toReversed().map((span) => `V${rounded(y(numbersOf(span)!.min))}H${rounded(x(span.from))}`);
  return `${stepsOf(line, ({ max }) => max, x, y)}${back.join("")}Z`;
}

/** The ages of a recording policy in days, which are its configuration. */
export interface PolicyAges {
  readonly everyEntry: number;
  readonly eachHour: number;
  readonly eachDay: number;
}

/** What a policy does with the entries as they get older, in words. */
export function keptText({ everyEntry, eachHour, eachDay }: PolicyAges): string {
  const later = [
    ...(eachHour > everyEntry ? [`then one for each hour until ${ageText(eachHour)}`] : []),
    ...(eachDay > Math.max(everyEntry, eachHour) ? [`then one for each day until ${ageText(eachDay)}`] : []),
  ];
  return [`Every entry is kept for ${ageText(everyEntry)}`, ...later.map((text, index) => (index === later.length - 1 ? `and ${text}` : text))].join(", ");
}

function ageText(days: number): string {
  const [count, unit] = days >= 365 && days % 365 === 0 ? [days / 365, "year"] : [days, "day"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** The policy to begin with when an administrator starts recording an output. */
export function fittingPolicy(suggested: string | undefined, look: HistoryLook): string {
  return suggested ?? { graph: "measurement", band: "on-off", list: "log" }[look];
}

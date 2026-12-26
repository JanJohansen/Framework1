import { lookOf, notRecorded, numbersOf, spansOf, unknownIn, type History, type HistoryEntry, type HistoryLook, type Period, type Span, type Statistics } from "@f1/sdk";
import type { PortLine } from "./object-details.ts";

// Whoever draws history here finds all of it in this file.
export { coloursOf, decimalsOf, durationText, keptText, linesOf, lookOf, notRecorded, numbersOf, numberText, spansOf, statisticsOf, tickText, timesOf, unknownIn, valuesOf, type HistoryLook, type Period, type PolicyAges, type Span, type Statistics, type ValueTime } from "@f1/sdk";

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

/** The policy to begin with when an administrator starts recording an output. */
export function fittingPolicy(suggested: string | undefined, look: HistoryLook): string {
  return suggested ?? { graph: "measurement", band: "on-off", list: "log" }[look];
}

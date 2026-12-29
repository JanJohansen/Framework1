/** What the browser draws, worked out without a page: what each output looks like, which of them share a graph, and what was known at a moment. */
import { area, curveStepAfter, line } from "d3-shape";
import { coloursOf, durationText, linesOf, lookOf, numbersOf, numberText, ownValueText, spansOf, standardTypeOf, statisticsOf, timesOf, unknownIn, valuesOf, type History, type HistoryEntry, type Period, type Span, type Statistics } from "@f1/sdk";

/** What is known of an output besides its history. The object can be gone, and then it is only the name. */
export interface OutputFacts {
  readonly label: string;
  readonly isEvent: boolean;
  readonly valueType?: unknown;
}

/** An event, or a part of the period with several. `value` is its data. */
export interface Happening {
  readonly at: number;
  readonly until?: number;
  readonly count: number;
  readonly value?: unknown;
}

/** One output with what it was in the period. */
export interface DrawnOutput {
  readonly address: string;
  readonly label: string;
  readonly objectName: string;
  /** Belongs to its place among those that are shown. */
  readonly color: string;
  /** Numbers are lines, events are marks, and everything else is a band. */
  readonly look: "line" | "band" | "marks";
  readonly unit: string;
  readonly spans: readonly Span[];
  readonly happenings: readonly Happening[];
  /** When F1 could not know anything about it. */
  readonly unknown: readonly Period[];
  textOf(value: unknown): string;
  /** Of a value in a band. */
  colorOf(value: unknown): string;
}

export interface DrawnFrom {
  readonly address: string;
  readonly objectName: string;
  readonly facts: OutputFacts;
  /** Where it is among those that are shown. */
  readonly place: number;
  readonly history: Pick<History, "entries" | "portType"> | undefined;
  /** What the answer is about. It can be another period than the one that is drawn, until the next answer has come. */
  readonly known: Period;
}

/** Puts together what is drawn of an output from `from` to `to`. */
export function drawnOutput({ address, objectName, facts, place, history, known }: DrawnFrom, from: number, to: number): DrawnOutput {
  const entries = history?.entries ?? [];
  const isEvent = facts.isEvent || history?.portType === "event";
  const isLine = lookOf({ ...facts, isEvent }, entries) === "graph";
  const { unit, choices } = standardTypeOf(facts.valueType) as { unit?: unknown; choices?: unknown };
  const names = new Map((Array.isArray(choices) ? choices : []).map(({ value, name }: { value: unknown; name?: string }) => [value, name]));
  const all = isEvent ? [] : spansOf(entries, Math.max(from, known.from), Math.min(to, known.to));
  // Values that are no numbers can be left from before the output was changed.
  const spans = isLine ? all.filter((span) => numbersOf(span) !== undefined) : all;
  const occurring = timesOf(spans).map(({ value }) => value);
  const isText = !isLine && names.size === 0 && !occurring.every((value) => typeof value === "boolean");
  const color = `var(--f1-series-${place + 1})`;
  const colours = coloursOf([...names.keys()], occurring);
  return {
    address,
    objectName,
    label: facts.label,
    color,
    look: isEvent ? "marks" : isLine ? "line" : "band",
    unit: isLine && typeof unit === "string" ? unit : "",
    spans,
    happenings: isEvent ? happeningsIn(entries, from, to) : [],
    unknown: isEvent ? entries.flatMap((entry) => ("missing" in entry ? clipped({ from: entry.ts, to: entry.until ?? to }, from, to) : [])) : unknownIn(spans, from, to),
    textOf: (value) => (isEvent && value === null ? "Happened" : (ownValueText(value, facts.valueType) ?? names.get(value) ?? plainText(value))),
    // Texts are all different, so the colour of the output says more than one for each would. False is as if nothing is there.
    colorOf: (value) => (value === true || isText ? color : value === false ? "transparent" : (colours.get(value) ?? color)),
  };
}

function plainText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value.join(", ");
  return JSON.stringify(value) ?? "";
}

function clipped(period: Period, from: number, to: number): Period[] {
  const inside = { from: Math.max(from, period.from), to: Math.min(to, period.to) };
  return inside.to > inside.from ? [inside] : [];
}

function happeningsIn(entries: readonly HistoryEntry[], from: number, to: number): Happening[] {
  return entries.flatMap((entry): Happening[] => {
    if ("missing" in entry || entry.ts > to || ("until" in entry ? entry.until : entry.ts) < from) return [];
    return ["until" in entry ? { at: entry.ts, until: entry.until, count: entry.count } : { at: entry.ts, count: 1, value: entry.value }];
  });
}

/** What is below each other: a graph for the numbers with the same unit, and a row for each of the others. */
export type Lane =
  | { readonly type: "graph"; readonly key: string; readonly unit: string; readonly outputs: readonly DrawnOutput[]; /** From the lowest to the highest number. */ readonly domain: readonly [number, number]; readonly unknown: readonly Period[] }
  | { readonly type: "row"; readonly key: string; readonly output: DrawnOutput };

/** The graphs come first, and otherwise the order is that in which the outputs were chosen. Two units in one graph would cross in places that mean nothing. */
export function lanesOf(outputs: readonly DrawnOutput[], from: number, to: number): Lane[] {
  const byUnit = Map.groupBy(outputs.filter(({ look }) => look === "line"), ({ unit }) => unit);
  const graphs = [...byUnit].map(([unit, members]): Lane => {
    const statistics = members.map(({ spans }) => statisticsOf(spans)).filter((each) => each !== undefined);
    const [min, max] = statistics.length === 0 ? [0, 1] : [Math.min(...statistics.map((each) => each.min)), Math.max(...statistics.map((each) => each.max))];
    // A value that never changes is in the middle.
    const room = min === max ? Math.abs(min) * 0.1 || 1 : 0;
    const known = members.flatMap(({ spans }) => spans).sort((first, second) => first.from - second.from);
    return { type: "graph", key: `graph ${unit}`, unit, outputs: members, domain: [min - room, max + room], unknown: unknownIn(known, from, to) };
  });
  return [...graphs, ...outputs.filter(({ look }) => look !== "line").map((output): Lane => ({ type: "row", key: output.address, output }))];
}

type Scale = (value: number) => number;

/** The lines of a number, as the `d` of SVG paths. A value holds until the next one, so it has steps, and where nothing is known it is broken. */
export function pathsOf(spans: readonly Span[], x: Scale, y: Scale): { line: string; range?: string }[] {
  type Point = { at: number; min: number; average: number; max: number };
  const lineOf = line<Point>().x(({ at }) => x(at)).y(({ average }) => y(average)).curve(curveStepAfter).digits(2);
  const areaOf = area<Point>().x(({ at }) => x(at)).y0(({ min }) => y(min)).y1(({ max }) => y(max)).curve(curveStepAfter).digits(2);
  return linesOf(spans).map((part) => {
    const points = part.map((span) => ({ at: span.from, ...numbersOf(span)! }));
    points.push({ ...points.at(-1)!, at: part.at(-1)!.to });
    return { line: lineOf(points)!, ...(part.some((span) => "compacted" in span) && { range: areaOf(points)! }) };
  });
}

/** The parts of a band. Where the entries are compacted, each value has a share of the height, always in the same order from the bottom. */
export function bandPartsOf({ spans, colorOf }: DrawnOutput): { from: number; to: number; color: string; bottom: number; share: number; value: unknown }[] {
  const order = timesOf(spans).sort((first, second) => second.duration - first.duration).map(({ value }) => value);
  return spans.flatMap((span) => {
    const values = [...valuesOf(span)].sort((first, second) => order.indexOf(first.value) - order.indexOf(second.value));
    const total = values.reduce((sum, { duration }) => sum + duration, 0);
    let bottom = 0;
    return values.map(({ value, duration }) => {
      const part = { from: span.from, to: span.to, color: colorOf(value), bottom, share: duration / total, value };
      bottom += part.share;
      return part;
    });
  });
}

const percent = (share: number) => (share > 0 && share < 0.01 ? "under 1%" : `${Math.round(share * 100)}%`);

/** What an output was at a moment, in words. An event happened if it was no further away than `near`. */
export function textAt({ look, spans, happenings, unknown, unit, textOf }: DrawnOutput, moment: number, near: number): string {
  if (look === "marks") {
    const distance = ({ at, until = at }: Happening) => Math.max(at - moment, moment - until, 0);
    const [closest] = happenings.filter((each) => distance(each) <= near).sort((first, second) => distance(first) - distance(second));
    if (closest) return closest.until === undefined ? textOf(closest.value) : `${closest.count} times`;
    return unknown.some(({ from, to }) => from <= moment && moment < to) ? "not known" : "–";
  }
  const span = spans.find(({ from, to }) => from <= moment && moment < to);
  if (!span) return "not known";
  const numbers = look === "line" ? numbersOf(span) : undefined;
  if (numbers) return `${"compacted" in span ? "ø " : ""}${numberText(numbers.average, 2)}${unit && ` ${unit}`}`;
  const values = valuesOf(span);
  const all = values.reduce((sum, { duration }) => sum + duration, 0);
  return values.length === 1 ? textOf(values[0]!.value) : values.map(({ value, duration }) => `${textOf(value)} ${percent(duration / all)}`).join(", ");
}

/** What an output was in all of the period, in words. */
export function summaryOf({ look, spans, happenings, unit, textOf }: DrawnOutput): string {
  if (look === "marks") {
    const count = happenings.reduce((sum, each) => sum + each.count, 0);
    return count === 0 ? "did not happen" : count === 1 ? "once" : `${count} times`;
  }
  if (look === "line") {
    const statistics = statisticsOf(spans);
    if (!statistics) return "not known";
    const { min, average, max } = statistics;
    const end = unit && ` ${unit}`;
    return min === max ? `${numberText(min, 2)}${end}` : `${numberText(min, 2)} to ${numberText(max, 2)}${end}, ø ${numberText(average, 2)}`;
  }
  const times = timesOf(spans).sort((first, second) => second.duration - first.duration);
  const all = times.reduce((sum, { duration }) => sum + duration, 0);
  const [longest] = times;
  if (!longest) return "not known";
  const isOn = times.find(({ value }) => value === true);
  if (isOn) return `true for ${durationText(isOn.duration)}, ${percent(isOn.duration / all)}`;
  return times.length === 1 ? textOf(longest.value) : `${textOf(longest.value)} ${percent(longest.duration / all)}, and ${times.length - 1} ${times.length === 2 ? "other" : "others"}`;
}

/** One line of the log. */
export interface LogLine {
  readonly at: number;
  readonly until?: number;
  readonly output: DrawnOutput;
  /** More than one only when it stands for several events or numbers. They have no `value`. */
  readonly count: number;
  readonly value?: unknown;
  /** What several numbers were from `at` to `until`. */
  readonly numbers?: Statistics;
  /** The value in words. */
  readonly text: string;
}

/**
 * The events, and when something other than a number changed, with the latest first. Only what each time is known of is there. Numbers are there when `withNumbers` is true, since
 * a power that changes every few seconds hides everything else. Where they are summed up, a line has what they were in that time.
 */
export function logOf(outputs: readonly DrawnOutput[], from: number, withNumbers = false): LogLine[] {
  return outputs
    .flatMap((output): LogLine[] => {
      if (output.look === "marks") return output.happenings.map(({ at, until, count, value }) => ({ at, ...(until === undefined ? { value } : { until }), output, count, text: until === undefined ? output.textOf(value) : count === 1 ? "Once" : `${count} times` }));
      if (output.look === "line") return withNumbers ? numberLinesOf(output, from) : [];
      // What it was when the period began did not happen in it.
      return output.spans.flatMap((span) => ("value" in span && span.from > from ? [{ at: span.from, output, count: 1, value: span.value, text: output.textOf(span.value) }] : []));
    })
    .sort((first, second) => second.at - first.at);
}

function numberLinesOf(output: DrawnOutput, from: number): LogLine[] {
  const end = output.unit && ` ${output.unit}`;
  return output.spans.flatMap((span): LogLine[] => {
    if ("compacted" in span) {
      const { average, min, max } = numbersOf(span)!;
      const text = min === max ? `${numberText(min, 3)}${end}` : `ø ${numberText(average, 3)}${end}, ${numberText(min, 3)} to ${numberText(max, 3)}`;
      return [{ at: span.from, until: span.to, output, count: span.compacted.count, numbers: { average, min, max }, text }];
    }
    return span.from > from ? [{ at: span.from, output, count: 1, value: span.value, text: `${numberText(span.value as number, 3)}${end}` }] : [];
  });
}

/** Whether changes of the output are only summed up in the period, so that the log does not have each of them. A number says so itself, with its average. */
export function isSummedUp({ look, spans }: DrawnOutput): boolean {
  return look === "band" && spans.some((span) => "compacted" in span);
}

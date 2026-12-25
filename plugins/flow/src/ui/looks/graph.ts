/** What a graph in a node draws, worked out without a page: which values share a plot, where everything is, and what was known at a moment. */
import { area, curveStepAfter, line } from "d3-shape";
import { linesOf, numbersOf, spansOf, standardTypeOf, statisticsOf, valuesOf, type HistoryEntry, type Span } from "@f1/sdk";

/** One thing that the graph shows, which is what is linked to one input. */
export interface GraphValue {
  /** The name of the input, such as `value1`. */
  readonly input: string;
  /** Belongs to the input, so it stays the same when another one gets or loses its link. */
  readonly color: string;
  readonly isBoolean: boolean;
  readonly unit: string;
  readonly spans: readonly Span[];
}

/** `valueType` is that of the output. When nobody knows it, the values themselves tell whether it is a boolean. */
export function graphValue(input: string, place: number, valueType: unknown, entries: readonly HistoryEntry[], from: number, to: number): GraphValue {
  const { type, unit } = standardTypeOf(valueType);
  const spans = spansOf(entries, from, to);
  const isBoolean = type === "boolean@1" || (type !== "number@1" && spans.some((span) => valuesOf(span).some(({ value }) => typeof value === "boolean")));
  return { input, color: `var(--f1-series-${place + 1})`, isBoolean, unit: typeof unit === "string" ? unit : "", spans: isBoolean ? spans : spans.filter((span) => numbersOf(span) !== undefined) };
}

/** The entries of several events that lead to the same input, in the order in which they happened. */
export const mergedEntries = (lists: readonly (readonly HistoryEntry[])[]): readonly HistoryEntry[] => (lists.length === 1 ? lists[0]! : lists.flat().sort((first, second) => first.ts - second.ts));

/** Numbers with the same unit, which share a plot. Two units in one plot would cross in places that mean nothing. */
export interface Plot {
  readonly unit: string;
  readonly values: readonly GraphValue[];
  /** From the lowest to the highest number. A value that never changes is in the middle. */
  readonly domain: readonly [number, number];
}

export function plotsOf(values: readonly GraphValue[]): Plot[] {
  const byUnit = new Map<string, GraphValue[]>();
  for (const value of values) if (!value.isBoolean && value.spans.length > 0) byUnit.set(value.unit, [...(byUnit.get(value.unit) ?? []), value]);
  return [...byUnit].map(([unit, members]) => {
    const statistics = members.map(({ spans }) => statisticsOf(spans)).filter((each) => each !== undefined);
    const [min, max] = [Math.min(...statistics.map((each) => each.min)), Math.max(...statistics.map((each) => each.max))];
    const room = min === max ? Math.abs(min) * 0.1 || 1 : 0;
    return { unit, values: members, domain: [min - room, max + room] };
  });
}

const bandHeight = 12;
const gap = 8;
/** Between two plots. The lowest number of the one is above the highest of the other. */
const plotGap = 16;
const axisHeight = 18;

export interface GraphPlaces {
  readonly hasTimes: boolean;
  /** Whether there is room for the numbers at the left. */
  readonly hasNumbers: boolean;
  readonly plots: readonly { readonly top: number; readonly height: number }[];
  readonly bands: readonly { readonly top: number; readonly height: number }[];
  /** Where the marks end and the axis of time begins. */
  readonly bottom: number;
}

/** Divides the space. The bands are at the bottom, and the plots share the rest. When there is little of it, the axes go before the lines do. */
export function placesIn(width: number, height: number, plots: number, bands: number): GraphPlaces {
  const forBands = bands * (bandHeight + gap);
  const wanted = Math.max(1, plots) * 36 + forBands;
  const hasTimes = height >= wanted + axisHeight && width >= 120;
  const bottom = Math.max(0, height - (hasTimes ? axisHeight : 2));
  const each = plots === 0 ? 0 : Math.max(4, (bottom - forBands - gap - plotGap * (plots - 1)) / plots);
  const plotsEnd = gap + plots * each + plotGap * (plots - 1);
  return {
    hasTimes,
    hasNumbers: width >= 180 && each >= 30,
    plots: Array.from({ length: plots }, (_, place) => ({ top: gap + place * (each + plotGap), height: each })),
    bands: Array.from({ length: bands }, (_, place) => ({ top: (plots === 0 ? Math.max(gap, bottom - forBands) : plotsEnd + gap) + place * (bandHeight + gap), height: bandHeight })),
    bottom,
  };
}

type Scale = (value: number) => number;

/** The lines of a number, as the `d` of SVG paths. A value holds until the next one, so it has steps, and where nothing is known it is broken. */
export function pathsOf({ spans }: GraphValue, x: Scale, y: Scale): { line: string; range?: string }[] {
  type Point = { at: number; min: number; average: number; max: number };
  const lineOf = line<Point>().x(({ at }) => x(at)).y(({ average }) => y(average)).curve(curveStepAfter);
  const areaOf = area<Point>().x(({ at }) => x(at)).y0(({ min }) => y(min)).y1(({ max }) => y(max)).curve(curveStepAfter);
  return linesOf(spans).map((part) => {
    const points = part.map((span) => ({ at: span.from, ...numbersOf(span)! }));
    points.push({ ...points.at(-1)!, at: part.at(-1)!.to });
    return { line: lineOf(points)!, ...(part.some((span) => "compacted" in span) && { range: areaOf(points)! }) };
  });
}

/** When a boolean was true. `share` is less than 1 where the entries are compacted, and it was true only for a part of the time. */
export function truePartsOf({ spans }: GraphValue): { from: number; to: number; share: number }[] {
  return spans.flatMap((span) => {
    const times = valuesOf(span);
    const all = times.reduce((sum, { duration }) => sum + duration, 0);
    const share = all === 0 ? 0 : times.filter(({ value }) => value === true).reduce((sum, { duration }) => sum + duration, 0) / all;
    return share > 0 ? [{ from: span.from, to: span.to, share }] : [];
  });
}

/** What the value was at a moment, in words, or nothing when it is not known. The latest one lasts until now. */
export function textAt({ spans, isBoolean, unit }: GraphValue, moment: number | undefined): string {
  const span = moment === undefined ? spans.at(-1) : spans.find(({ from, to }) => from <= moment && moment < to);
  if (!span) return "";
  if (isBoolean) return valuesOf(span).length === 1 ? String(valuesOf(span)[0]!.value) : "true and false";
  const { average } = numbersOf(span)!;
  return `${"compacted" in span ? "ø " : ""}${Math.round(average * 100) / 100}${unit && ` ${unit}`}`;
}

import type { ChosenFilters, Filter } from "@f1/sdk/vue";

/** One line as `f1/app` sends it. See the description of its output `log`. */
export interface LogLine {
  readonly ts: number;
  readonly source: string;
  readonly isError: boolean;
  readonly text: string;
}

/** One on the page. The number only grows, and says which are new. */
export interface NumberedLine extends LogLine {
  readonly number: number;
}

/** As many as F1 keeps. */
const mostLines = 2000;
/** So many lines in a row are compared to find where what is known ends, since the same line can be written again and again. */
const compared = 5;

/** With lines that have just been written. */
export function withNew(known: readonly NumberedLine[], lines: readonly LogLine[]): readonly NumberedLine[] {
  const next = (known.at(-1)?.number ?? 0) + 1;
  return [...known, ...lines.map((line, place) => ({ ...line, number: next + place }))].slice(-mostLines);
}

/** With what a stream begins with, which are the latest lines. After a lost connection, most of them are known already, and only the rest is added. */
export function withLatest(known: readonly NumberedLine[], latest: readonly LogLine[]): readonly NumberedLine[] {
  if (known.length === 0) return withNew([], latest);
  for (let end = latest.length; end > 0; end--) {
    const count = Math.min(compared, end, known.length);
    const isSame = Array.from({ length: count }, (_, back) => back + 1).every((back) => areSame(known.at(-back)!, latest[end - back]!));
    if (isSame) return withNew(known, latest.slice(end));
  }
  if (latest.length === 0) return known;
  // None is known any more. The numbers go on, so that all of them count as new.
  return withNew(known, latest).slice(-latest.length);
}

const areSame = (first: LogLine, second: LogLine) => first.ts === second.ts && first.source === second.source && first.isError === second.isError && first.text === second.text;

/** The filters of the log, with each source that has lines. `nameOf` gives what people call one. */
export function filtersOf(lines: readonly LogLine[], nameOf: (source: string) => string): readonly Filter[] {
  const counts = new Map<string, number>();
  for (const { source } of lines) counts.set(source, (counts.get(source) ?? 0) + 1);
  const errors = lines.filter(({ isError }) => isError).length;
  return [
    { key: "source", title: "Source", several: true, values: [...counts].map(([value, count]) => ({ value, name: nameOf(value), hint: value, count })).sort((first, second) => first.name.localeCompare(second.name)) },
    { key: "output", title: "Output", values: [{ value: "stdout", name: "stdout", count: lines.length - errors }, { value: "stderr", name: "stderr", count: errors }] },
  ];
}

export function filtered<Line extends LogLine>(lines: readonly Line[], { source = [], output = [] }: ChosenFilters): readonly Line[] {
  if (source.length === 0 && output.length === 0) return lines;
  return lines.filter((line) => (source.length === 0 || source.includes(line.source)) && (output.length === 0 || output.includes(line.isError ? "stderr" : "stdout")));
}

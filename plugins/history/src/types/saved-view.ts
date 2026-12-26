import { defineTree, F1Error, type Tree } from "@f1/sdk";

/** An output of an object. */
export interface OutputPlace {
  readonly object: string;
  readonly output: string;
}

/** The time that Browse shows, in milliseconds. */
export interface ShownPeriod {
  readonly length: number;
  /** When it ends, since 1970 in UTC. Without it, it is now, and the page follows what happens. */
  readonly to?: number;
}

/** What one sees in Browse, which is also what a saved view has. A view whose period has no end always shows the latest time, such as the last week. */
export interface SeenHistory {
  readonly shown: readonly OutputPlace[];
  readonly period: ShownPeriod;
  /** Whether the log has numbers too. */
  readonly logsNumbers?: true;
}

/** There are as many colours. */
export const mostShown = 8;

/** The type of a saved view, and the object that makes them and has their tree. */
export const viewTypeName = "history.view@1";
export const viewsId = "history/views";

export type ViewTree = Tree<"view">;
export const viewTree = defineTree("view");

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

/** Reads what a view is to have, or refuses it with the reason. What does not belong in it is left out. */
export function readSeen(value: unknown): SeenHistory {
  const invalid = (reason: string) => new F1Error("invalid", reason);
  if (!isRecord(value) || !Array.isArray(value.shown) || !isRecord(value.period)) throw invalid("A view must have a list of outputs and a period");
  const shown = value.shown.map((each): OutputPlace => {
    if (!isRecord(each) || !isText(each.object) || !isText(each.output)) throw invalid("Each output of a view must have an object and the name of an output");
    return { object: each.object, output: each.output };
  });
  if (shown.length === 0) throw invalid("A view must have at least one output");
  if (shown.length > mostShown) throw invalid(`A view can have at most ${mostShown} outputs`);
  const { length, to } = value.period;
  if (!Number.isSafeInteger(length) || (length as number) <= 0) throw invalid("The length of the period must be a whole number of milliseconds above 0");
  if (to !== undefined && !Number.isSafeInteger(to)) throw invalid("The end of the period must be a whole number of milliseconds");
  return { shown, period: { length: length as number, ...(to !== undefined && { to: to as number }) }, ...(value.logsNumbers === true && { logsNumbers: true }) };
}

/** Whether one sees the same. The order of the outputs counts, since it decides their colours. */
export function isSameSeen(first: SeenHistory, second: SeenHistory): boolean {
  const { period, shown, logsNumbers } = second;
  return (
    first.period.length === period.length &&
    first.period.to === period.to &&
    first.logsNumbers === logsNumbers &&
    first.shown.length === shown.length &&
    first.shown.every(({ object, output }, index) => object === shown[index]!.object && output === shown[index]!.output)
  );
}

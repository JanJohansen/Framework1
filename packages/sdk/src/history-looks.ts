/** How history is shown and how recording is put into words, for everything that does it, so that the Explorer and the History plugin say and draw the same. */
import type { HistoryEntry, RecordingDecision } from "@f1/protocol";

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

/** What F1 says instead of a policy when an output is not recorded. */
export const notRecorded = "off";

/** Whether an output is recorded and who has decided it, such as "As the type Light: Not recorded". `typeTitle` is what people call the type. */
export function decisionText({ isRecorded, by }: RecordingDecision, typeTitle: string): string {
  const who = { output: "chosen for this output", object: "the whole object", type: `the type ${typeTitle}`, plugin: "the plugin suggests", nobody: "the plugin suggests" }[by];
  return `As ${who}: ${isRecorded ? "Recorded" : "Not recorded"}`;
}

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

/** The ages of a recording policy in days, which are its configuration. One for what cannot be compacted has only the first. */
export interface PolicyAges {
  readonly everyEntry: number;
  readonly eachHour?: number;
  readonly eachDay?: number;
}

/** What a policy does with the entries as they get older, in words. */
export function keptText({ everyEntry, eachHour = 0, eachDay = 0 }: PolicyAges): string {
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

/** How the history storage has a port and its values in the file. */
import type { HistoryForm } from "./compacting.ts";

/** The ages in days up to which every entry is kept, then one for each hour, and then one for each day. An age that is not higher than the one before it means nothing. */
export interface PolicyAges {
  readonly everyEntry: number;
  readonly eachHour: number;
  readonly eachDay: number;
}

/** A port as it is saved. */
export interface Series {
  readonly id: number;
  form: HistoryForm;
  ages: PolicyAges;
  /** The time from which nothing is known, or `null` while F1 can hear the port. */
  gap: number | null;
  /** Only for an event: the time from which F1 has heard it, apart from the gaps. `null` until it has. */
  since: number | null;
  /** The latest value of a state that is known, as it is saved. `undefined` if there has been none. */
  last?: { readonly ts: number; readonly saved: Saved };
}

/**
 * A value in the file. A number is saved as it is, and everything else as JSON. Two things are no values: `null` is the start of a gap,
 * and the text `+` says that F1 hears an event again.
 */
export type Saved = number | string | null;
export const heardAgain = "+";

export interface Row {
  readonly ts: number;
  /** Tells entries with the same time apart. It is -1 for what still held when the entries before it were compacted. */
  readonly seq: number;
  readonly value: Saved;
}

export function savedOf(value: unknown): number | string {
  return typeof value === "number" ? value : JSON.stringify(value);
}

export function valueOf(saved: number | string): unknown {
  return typeof saved === "number" ? saved : JSON.parse(saved);
}

/** The text of a record can have its fields in another order. */
export function isSameValue(first: Saved, second: Saved): boolean {
  if (first === second) return true;
  return typeof first === "string" && typeof second === "string" && first.startsWith("{") && second.startsWith("{") && Bun.deepEquals(JSON.parse(first), JSON.parse(second));
}

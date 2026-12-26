import type { Client, HistoryEntry } from "@f1/sdk";

/** More gaps than this in a row mean that something else is wrong. */
const mostGaps = 10;

/** The last value of an output that F1 has recorded. */
export interface LastKnown {
  value: unknown;
  /** Since when it was so. */
  ts: number;
  /** Since when nothing is known. Missing if the value held until the end. */
  until?: number;
}

/**
 * Finds what F1 has recorded as the last value of an output before a moment. `undefined` when it has recorded none, or has only a summary of that time. It asks
 * about a single millisecond, since the answer has what held then, however long ago that began. When it was a gap, it asks about the time before the gap.
 */
export async function lastKnown(f1: Client, address: string, before: number): Promise<LastKnown | undefined> {
  let until: number | undefined;
  for (let count = 0; count < mostGaps; count++) {
    const to = until ?? before;
    const { entries } = await f1.get(address as `${string}/${string}:outputs.${string}`, { history: { from: to - 1, to } });
    const held = entries.findLast(({ ts }) => ts < to);
    if (!held) return undefined;
    const value = valueIn(held);
    if (value !== undefined) return { value, ts: held.ts, ...(until !== undefined && { until }) };
    if (!("missing" in held)) return undefined;
    until = held.ts;
  }
  return undefined;
}

/** A time that has been summed up has a value only if it was the same all along. */
function valueIn(entry: HistoryEntry): unknown {
  if ("value" in entry) return entry.value ?? undefined;
  return "min" in entry && entry.min === entry.max ? entry.min : undefined;
}

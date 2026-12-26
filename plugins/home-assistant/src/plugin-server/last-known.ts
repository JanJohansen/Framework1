import type { Client, HistoryEntry } from "@f1/sdk";

const day = 86_400_000;
/** It is nearly always found in the first. A longer time is a larger answer, in which F1 may have summed up the entries. */
const lookedBack = [day, 30 * day, 2000 * day];

/** The last value of an output that F1 has recorded. */
export interface LastKnown {
  value: unknown;
  /** Since when it was so. */
  ts: number;
  /** Since when nothing is known. Missing if the value held until the end. */
  until?: number;
}

/** Finds what F1 has recorded as the last value of an output before a moment. `undefined` when it has recorded none. */
export async function lastKnown(f1: Client, address: string, before: number): Promise<LastKnown | undefined> {
  for (const length of lookedBack) {
    const { entries } = await f1.get(address as `${string}/${string}:outputs.${string}`, { history: { from: before - length, to: before } });
    const index = entries.findLastIndex((entry) => valueIn(entry) !== undefined);
    if (index === -1) continue;
    const entry = entries[index]!;
    const next = entries[index + 1];
    return { value: valueIn(entry), ts: entry.ts, ...(next && { until: next.ts }) };
  }
  return undefined;
}

/** A time that has been summed up has a value only if it was the same all along. */
function valueIn(entry: HistoryEntry): unknown {
  if ("value" in entry) return entry.value ?? undefined;
  return "min" in entry && entry.min === entry.max ? entry.min : undefined;
}

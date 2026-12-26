import type { OutputKind, RecordedOutput } from "@f1/protocol";
import { dayLength, type HistoryForm } from "./compacting.ts";
import type { PolicyAges } from "./storage.ts";

/** What has been counted of a port in the file. */
export interface PortCount {
  /** Entries that are not compacted. */
  readonly entries: number;
  /** The time of the first of them. */
  readonly first?: number;
  /** The length of their values in the file. */
  readonly valueBytes: number;
  readonly compacted: number;
  readonly firstCompacted?: number;
  readonly durationBytes: number;
}

/** How much history of a port there is. The policy is known only to whoever knows the objects. */
export type PortSize = Omit<RecordedOutput, "policy">;

/** What kind of values a port has, as far as the history itself shows it. `last` is the latest value that is known. */
export function kindOf(form: HistoryForm, last: unknown): OutputKind | undefined {
  if (form === "number" || form === "event") return form;
  if (last === undefined) return undefined;
  if (form === "choice") return typeof last === "boolean" ? "boolean" : "choice";
  return typeof last === "string" ? "text" : "other";
}

/** Before this, nobody can tell how often something changes. */
const leastKnown = 3_600_000;

/** What SQLite takes for an entry besides its value, and how much of each page is not used. Measured with 200,000 entries of each form. */
const entryBytes = 16;
const unusedShare = 1.1;
const compactedBytes = 70;
/** A usual length of the text that says how long each value of a choice lasted. */
const usualDurationBytes = 70;

/**
 * The size of a port, and what it is expected to be when the port has been recorded for as long as its policy keeps anything, if it goes on
 * changing as often. Both are estimates, since SQLite does not tell how much each port takes. Nothing is expected before the port has been recorded for an hour.
 */
export function sizeOf(address: string, form: HistoryForm, ages: PolicyAges, count: PortCount, now: number): PortSize {
  const { entries, first, valueBytes, compacted, firstCompacted, durationBytes } = count;
  const taken = (entries * entryBytes + valueBytes) * unusedShare;
  const since = Math.min(first ?? Infinity, firstCompacted ?? Infinity);
  const size = { address, entries: entries + compacted, bytes: Math.round(taken + compacted * compactedBytes + durationBytes), ...(since < Infinity && { since }) };
  if (first === undefined || now - since < leastKnown) return size;

  const { everyEntry, eachHour, eachDay } = ages;
  // What a state was at the beginning is no change.
  const changes = form === "event" ? entries : entries - 1;
  const perDay = changes / (Math.max(now - first, leastKnown) / dayLength);
  // Hours and days in which nothing changed are one entry together.
  const hourly = Math.max(0, eachHour - everyEntry) * Math.min(24, perDay);
  const daily = Math.max(0, eachDay - Math.max(everyEntry, eachHour)) * Math.min(1, perDay);
  const each = compactedBytes + (form === "choice" ? usualDurationBytes : 0);
  const later = form === "other" ? 0 : (hourly + daily) * each;
  return { ...size, expectedBytes: Math.round((1 + perDay * everyEntry) * (taken / entries) + later) };
}

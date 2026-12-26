/** The time that the browser shows, and how one moves in it. All of it is in milliseconds. */
import { durationText, type Period } from "@f1/sdk";
import type { ShownPeriod } from "../types/saved-view.ts";

export type { ShownPeriod };

const hour = 3_600_000;
const day = 24 * hour;

/** The lengths that have a button and a name in the address. */
export const namedLengths = { hour, day, week: 7 * day, month: 30 * day, year: 365 * day } as const;

export const usualPeriod: ShownPeriod = { length: day };

/** Closer than this, there is nothing more to see, since F1 seldom hears of something more often than each second. */
const shortest = 10_000;
const longest = 20 * 365 * day;

/** Such as "the last week". */
export function lastText(length: number): string {
  const name = Object.entries(namedLengths).find(([, named]) => named === length)?.[0];
  return `the last ${name ?? durationText(length)}`;
}

export function rangeOf({ length, to }: ShownPeriod, now: number): Period {
  const end = to ?? now;
  return { from: end - length, to: end };
}

/** A period that would end later than now ends now, and follows what happens. */
function endingAt(to: number, length: number, now: number): ShownPeriod {
  const kept = Math.round(Math.min(longest, Math.max(shortest, length)));
  return to >= now ? { length: kept } : { length: kept, to: Math.round(to) };
}

/** Exactly what the user has marked, or a little more around it when that is very short. */
export function marked(from: number, to: number, now: number): ShownPeriod {
  const missing = Math.max(0, shortest - (to - from));
  return endingAt(to + missing / 2, to - from + missing, now);
}

/** `factor` is below 1 to see less time in more detail. What is at `around` stays where it is. */
export function zoomed(period: ShownPeriod, factor: number, around: number, now: number): ShownPeriod {
  const { from, to } = rangeOf(period, now);
  const length = Math.min(longest, Math.max(shortest, (to - from) * factor));
  const place = (around - from) / (to - from);
  return endingAt(around + (1 - place) * length, length, now);
}

/** Moves by a part of what is shown, and a negative one goes back. */
export function moved(period: ShownPeriod, share: number, now: number): ShownPeriod {
  return endingAt((period.to ?? now) + share * period.length, period.length, now);
}

import type { Settings } from "../types/block-types.ts";

const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const minutesInDay = 24 * 60;

/**
 * Whether the schedule is on at this moment, in the time zone of the computer. One that ends before it begins goes past midnight, and then belongs to
 * the day on which it began. When both times are the same, it lasts the whole day and night.
 */
export function isScheduled({ from, to, days }: Settings, now: Date): boolean {
  const isDay = (day: number) => (days as string[]).includes(dayNames[(day + 7) % 7]!);
  const [start, end] = [minutesIn(from as string), minutesIn(to as string)];
  const minutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const today = now.getDay();
  if (start < end) return isDay(today) && minutes >= start && minutes < end;
  return (isDay(today) && minutes >= start) || (isDay(today - 1) && minutes < end);
}

/** In milliseconds. The clock is then a moment into the next minute, and never still in this one. */
export function untilNextMinute(now: Date): number {
  return 60_000 - (now.getTime() % 60_000) + 20;
}

/** Since midnight, for a time such as `14:30` or `14:30:15`. */
function minutesIn(time: string): number {
  const [hours = 0, minutes = 0, seconds = 0] = time.split(":").map(Number);
  return (hours * 60 + minutes + seconds / 60) % minutesInDay;
}

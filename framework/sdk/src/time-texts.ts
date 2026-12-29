/**
 * How F1 writes times, for every page, so that they look the same everywhere whatever the language of the browser is: year, month and day,
 * then the time in the 24-hour system. Everything is in the time zone of the reader.
 */

const two = (number: number) => String(number).padStart(2, "0");

/** Such as `2026-12-26`. */
export function dayText(time: number): string {
  const date = new Date(time);
  return `${String(date.getFullYear()).padStart(4, "0")}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export type Precision = "milliseconds" | "seconds" | "minutes";

/** The time of day, such as `14:05:09`. */
export function clockText(time: number, precision: Precision = "seconds"): string {
  const date = new Date(time);
  const seconds = precision === "minutes" ? "" : `:${two(date.getSeconds())}`;
  const milliseconds = precision === "milliseconds" ? `.${String(date.getMilliseconds()).padStart(3, "0")}` : "";
  return `${two(date.getHours())}:${two(date.getMinutes())}${seconds}${milliseconds}`;
}

/** Such as `2026-12-26 14:05:09`. */
export function momentText(time: number, precision?: Precision): string {
  return `${dayText(time)} ${clockText(time, precision)}`;
}

/** From when to when, such as `2026-12-26 14:05 – 15:05`. The day is written once when it is the same. In less than five minutes, the seconds matter. */
export function periodText(from: number, to: number): string {
  const end = Math.max(from, to);
  const precision = end - from < 5 * 60_000 ? "seconds" : "minutes";
  return `${momentText(from, precision)} – ${dayText(from) === dayText(end) ? clockText(end, precision) : momentText(end, precision)}`;
}

/**
 * Each midnight inside a period, where the reader is, for a faint line in a drawing where a new date begins. There are none when they would be more than `most`, since so many
 * lines would hide what is drawn. The two ends are not inside.
 */
export function midnightsIn(from: number, to: number, most: number): number[] {
  const midnights: number[] = [];
  const day = new Date(from);
  day.setHours(0, 0, 0, 0);
  // By the calendar, since a day has 23 or 25 hours when the clocks change.
  for (day.setDate(day.getDate() + 1); day.getTime() < to; day.setDate(day.getDate() + 1)) {
    if (midnights.length >= most) return [];
    midnights.push(day.getTime());
  }
  return midnights;
}

/** What a mark on the axis of time is called: the time, the month and the day at midnight, and the year at new year. */
export function tickText(time: Date): string {
  if (time.getSeconds() !== 0) return clockText(time.getTime());
  if (time.getHours() !== 0 || time.getMinutes() !== 0) return clockText(time.getTime(), "minutes");
  return time.getMonth() === 0 && time.getDate() === 1 ? String(time.getFullYear()) : dayText(time.getTime()).slice(-5);
}

/** The time of day that somebody has written, as F1 keeps it: `8:05`, `0805` and `08.05` are all `08:05`. `undefined` when it is none. */
export function clockFrom(written: string): string | undefined {
  const [, hours, minutes, seconds] = /^\s*(\d{1,2})[:.]?(\d{2})(?:[:.]?(\d{2}))?\s*$/.exec(written) ?? [];
  if (hours === undefined || Number(hours) > 23 || Number(minutes) > 59 || Number(seconds ?? 0) > 59) return undefined;
  return [two(Number(hours)), minutes, ...(seconds === undefined ? [] : [seconds])].join(":");
}

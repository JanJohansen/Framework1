const dayAndTime = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } as const;
const withoutYear = new Intl.DateTimeFormat(undefined, dayAndTime);
const withYear = new Intl.DateTimeFormat(undefined, { ...dayAndTime, year: "numeric" });
const withSeconds = new Intl.DateTimeFormat(undefined, { ...dayAndTime, second: "2-digit" });
const all = new Intl.DateTimeFormat(undefined, { ...dayAndTime, second: "2-digit", year: "numeric" });

const isThisYear = (time: number) => new Date(time).getFullYear() === new Date().getFullYear();

/** From when to when. What is the same at both ends is written once, and the year only when it is not this one. In less than five minutes, the seconds matter. */
export function periodText(from: number, to: number): string {
  const isShort = to - from < 5 * 60_000;
  const format = isThisYear(from) && isThisYear(to) ? (isShort ? withSeconds : withoutYear) : isShort ? all : withYear;
  return format.formatRange(from, Math.max(from, to));
}

/** One moment, to the second. */
export function exactText(time: number): string {
  return (isThisYear(time) ? withSeconds : all).format(time);
}

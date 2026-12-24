import { onScopeDispose, ref, type Ref } from "vue";

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

/** How long ago something was, such as "5 min ago". Both are milliseconds since 1970 in UTC. */
export function since(time: number, now: number): string {
  const passed = now - time;
  if (passed < minute) return "just now";
  if (passed < hour) return `${Math.floor(passed / minute)} min ago`;
  // Up to two days in hours, since "1 day ago" could be yesterday morning or the evening.
  if (passed < 2 * day) return `${Math.floor(passed / hour)} h ago`;
  return `${Math.floor(passed / day)} days ago`;
}

/** The exact date and time, for those who point at how long ago it was. */
export function exactly(time: number): string {
  return new Date(time).toLocaleString();
}

/** The time of day, such as 14:03:22, for something that has just happened. */
export function timeOfDay(time: number): string {
  return new Date(time).toLocaleTimeString();
}

const withoutYear = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const withYear = new Intl.DateTimeFormat(undefined, { year: "numeric", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** From when to when. What is the same at both ends, such as the day, is written once, and the year only when it is not this one. */
export function periodText(from: number, to: number, now = Date.now()): string {
  const thisYear = new Date(now).getFullYear();
  const format = new Date(from).getFullYear() === thisYear && new Date(to).getFullYear() === thisYear ? withoutYear : withYear;
  return format.formatRange(from, Math.max(from, to));
}

/** The time now, which goes on by itself while the component is there. The usual is often enough for a text that changes once a minute. Call it in `setup`. */
export function useNow(everyMs = 10_000): Readonly<Ref<number>> {
  const now = ref(Date.now());
  const timer = setInterval(() => (now.value = Date.now()), everyMs);
  onScopeDispose(() => clearInterval(timer));
  return now;
}

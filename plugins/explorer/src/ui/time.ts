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

/** The time now, which goes on by itself while the component is there. The usual is often enough for a text that changes once a minute. Call it in `setup`. */
export function useNow(everyMs = 10_000): Readonly<Ref<number>> {
  const now = ref(Date.now());
  const timer = setInterval(() => (now.value = Date.now()), everyMs);
  onScopeDispose(() => clearInterval(timer));
  return now;
}

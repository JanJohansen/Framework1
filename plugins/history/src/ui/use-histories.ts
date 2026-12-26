import { onScopeDispose, ref, shallowReactive, watch } from "vue";
import type { History, Period, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { rangeOf, type ShownPeriod } from "./period.ts";

/** About one for every other pixel of a wide window. F1 compacts the answer when there are more. */
const askedEntries = 800;
/** So many can come afterwards before the whole is asked for again, so that a page that is open for days does not become slow. */
const mostEntries = 3 * askedEntries;
/** While the user turns the wheel, there is a new period many times a second, and only the last is asked for. */
const settledAfter = 150;

/** What there is of an output, with the period that it is about. The last value holds until the end of it. */
export interface KnownHistory {
  readonly history: History;
  readonly known: Period;
}

/**
 * The history of several outputs in the same period, and what happens afterwards when the period ends now. What was there stays until the next answer has come,
 * so that nothing blinks when one zooms. `now` is the time of the server, whose clock can be another than that of this computer. Call it in `setup`.
 */
export function useHistories(addresses: () => readonly string[], period: () => ShownPeriod) {
  const f1 = useF1();
  const histories = shallowReactive(new Map<string, KnownHistory>());
  /** Why something could not be read, by its address. */
  const failures = shallowReactive(new Map<string, string>());
  const followed = new Map<string, () => void>();
  const now = ref(Date.now());
  let clockError = 0;
  let clock: ReturnType<typeof setInterval> | undefined;
  let settling: ReturnType<typeof setTimeout> | undefined;

  function show(address: string, history: History, isFollowed: boolean) {
    failures.delete(address);
    histories.set(address, { history, known: { from: history.from, to: isFollowed ? Infinity : history.to } });
    if (isFollowed) now.value = Math.max(Date.now() + clockError, history.entries.at(-1)?.ts ?? 0);
  }

  function follow(address: string) {
    const asked = period();
    let isStopped = false;
    const fail = (error: unknown) => !isStopped && failures.set(address, error instanceof Error ? error.message : String(error));
    if (asked.to !== undefined) {
      f1.get(address, { history: { ...rangeOf(asked, asked.to), maxEntries: askedEntries } }).then((history) => !isStopped && show(address, history, false), fail);
      followed.set(address, () => (isStopped = true));
      return;
    }
    let waiting: ReturnType<typeof setTimeout> | undefined;
    let isFirst = true;
    const following = f1.subscribe(address, { history: { seconds: asked.length / 1000, maxEntries: askedEntries } }) as Subscription<History | undefined>;
    const update = () => {
      waiting = undefined;
      const history = following.data;
      if (isStopped || !history) return;
      if (isFirst) clockError = history.to - Date.now();
      isFirst = false;
      if (history.entries.length > mostEntries) {
        stop(address);
        return follow(address);
      }
      show(address, history, true);
    };
    // Many values can come at once, and are drawn together.
    following.onChange(() => (waiting ??= setTimeout(update, 100)));
    following.ready.then(update, fail);
    followed.set(address, () => {
      isStopped = true;
      clearTimeout(waiting);
      following.cancel();
    });
  }
  function stop(address: string) {
    followed.get(address)?.();
    followed.delete(address);
  }

  function followOnly(wanted: readonly string[], isOtherPeriod: boolean) {
    for (const address of [...followed.keys()]) if (isOtherPeriod || !wanted.includes(address)) stop(address);
    for (const address of wanted) if (!followed.has(address)) follow(address);
  }

  watch(
    [() => addresses().join("\n"), () => JSON.stringify(period())],
    ([joined, asked], [, before]) => {
      const wanted = joined === "" ? [] : joined.split("\n");
      for (const address of [...histories.keys(), ...failures.keys()]) {
        if (wanted.includes(address)) continue;
        histories.delete(address);
        failures.delete(address);
      }
      clearTimeout(settling);
      if (before === undefined || before === asked) followOnly(wanted, false);
      else settling = setTimeout(followOnly, settledAfter, wanted, true);
      clearInterval(clock);
      // Often enough that the drawing moves by about a pixel.
      clock = setInterval(() => (now.value = Date.now() + clockError), Math.min(60_000, Math.max(1000, period().length / 800)));
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    clearTimeout(settling);
    clearInterval(clock);
    for (const address of [...followed.keys()]) stop(address);
  });

  return { histories, failures, now };
}

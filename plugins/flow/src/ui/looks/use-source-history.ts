import { onScopeDispose, ref, shallowReactive, watch } from "vue";
import type { History, Scope, Subscription } from "@f1/sdk";

/** About one for every pixel of a graph. F1 compacts the answer when there are more. */
const askedEntries = 400;
/** So many can come afterwards before the whole is asked for again, so that a flow that is open for days does not become slow. */
const mostEntries = 3 * askedEntries;

/**
 * Follows the history of several outputs for the last `seconds`, each with one subscription that gives what has been recorded and then what happens. Outputs
 * that are not wanted any more are left at once, and the others are not disturbed. `now` is the time of the server, whose clock can be another than that of this computer.
 * Call it in `setup`.
 */
export function useSourceHistory(f1: Scope, addresses: () => readonly string[], seconds: () => number) {
  const histories = shallowReactive(new Map<string, History>());
  const followed = new Map<string, () => void>();
  const now = ref(Date.now());
  let clockError = 0;
  let clock: ReturnType<typeof setInterval> | undefined;

  function follow(address: string) {
    let isStopped = false;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    const following = f1.subscribe(address as `${string}:outputs.${string}`, { history: { seconds: seconds(), maxEntries: askedEntries } }) as Subscription<History | undefined>;
    const show = () => {
      waiting = undefined;
      const history = following.data;
      if (isStopped || !history) return;
      if (!histories.has(address)) clockError = history.to - Date.now();
      if (history.entries.length > mostEntries && history.recording !== "off") {
        stop(address);
        return follow(address);
      }
      histories.set(address, history);
      now.value = Math.max(Date.now() + clockError, history.entries.at(-1)?.ts ?? 0);
    };
    // Many values can come at once, and are drawn together.
    following.onChange(() => (waiting ??= setTimeout(show, 100)));
    // What cannot be read is as what is not known.
    following.ready.then(show, () => {});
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

  watch(
    [() => [...new Set(addresses())].sort().join("\n"), seconds],
    ([joined, length], [, before]) => {
      const wanted = new Set(joined === "" ? [] : joined.split("\n"));
      for (const address of [...followed.keys()]) {
        if (wanted.has(address) && length === before) continue;
        stop(address);
        // With another time, the old picture stays until the new one is there.
        if (!wanted.has(address)) histories.delete(address);
      }
      for (const address of wanted) if (!followed.has(address)) follow(address);
      clearInterval(clock);
      // Often enough that the graph moves by about a pixel.
      clock = setInterval(() => (now.value = Date.now() + clockError), Math.min(60_000, Math.max(1000, length * 3)));
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    clearInterval(clock);
    for (const address of [...followed.keys()]) stop(address);
  });

  return { histories, now };
}

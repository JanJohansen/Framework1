import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import type { History, Scope, Subscription } from "@f1/sdk";
import { periodOf, rangeLengths, type HistoryPlace, type Period } from "./history.ts";
import { messageOf } from "./object-details.ts";
import { throttle } from "./throttle.ts";

/**
 * How many entries are asked for. For a graph, it is about one for every other pixel. F1 compacts the answer when there are more, and then tells how
 * many times an event happened, while only the latest of what cannot be compacted, such as texts, are there.
 */
const shownEntries = 500;
/** So many can come afterwards before the whole is asked for again, so that a window that is open for days does not become slow. */
const mostEntries = 3 * shownEntries;

/** The history that is there to be shown. The period belongs to the entries, so that what is seen stays right while the next is fetched. */
export interface ShownHistory extends Period {
  readonly place: HistoryPlace;
  readonly history: History;
}

/**
 * Fetches the history of the output at `address` for the period in `place`, and follows what happens when the period ends now. Both can change. What was
 * shown of the same output before stays in `shown` until the next has arrived. Call it in `setup`.
 */
export function useHistory(f1: Scope, address: () => string, place: () => HistoryPlace) {
  const answer = shallowRef<{ address: string; place: HistoryPlace; history: History; clockError: number }>();
  const isLoading = ref(true);
  const failure = ref("");
  const time = ref(Date.now());
  const clock = setInterval(() => (time.value = Date.now()), 5000);
  /** Goes up when everything has to be asked for again. */
  const round = ref(0);
  let stopLast = () => {};

  function load() {
    stopLast();
    const asked = place();
    const askedAddress = address() as `${string}:outputs.${string}`;
    let isStopped = false;
    let clockError: number | undefined;
    isLoading.value = true;
    failure.value = "";
    const show = (history: History) => {
      if (isStopped) return;
      // The times are those of the server, whose clock can be another than that of this computer.
      clockError ??= history.to - Date.now();
      time.value = Date.now();
      answer.value = { address: askedAddress, place: asked, history, clockError: asked.to === undefined ? clockError : 0 };
      isLoading.value = false;
    };
    const fail = (error: unknown) => {
      if (isStopped) return;
      failure.value = messageOf(error);
      isLoading.value = false;
    };

    if (asked.to !== undefined) {
      f1.get(askedAddress, { history: { ...periodOf(asked, asked.to), maxEntries: shownEntries } }).then(show, fail);
      stopLast = () => (isStopped = true);
      return;
    }
    const following = f1.subscribe(askedAddress, { history: { seconds: rangeLengths[asked.range] / 1000, maxEntries: shownEntries } }) as Subscription<History>;
    const changed = throttle(() => {
      const history = following.data;
      if (history && history.entries.length > mostEntries) round.value++;
      else if (history) show(history);
    }, 100);
    following.onChange(changed.request);
    following.ready.then(() => following.data && show(following.data), fail);
    stopLast = () => {
      isStopped = true;
      changed.cancel();
      following.cancel();
    };
  }

  watch([address, () => JSON.stringify(place()), round], load, { immediate: true });
  onScopeDispose(() => {
    clearInterval(clock);
    stopLast();
  });

  const shown = computed<ShownHistory | undefined>(() => {
    if (answer.value?.address !== address()) return undefined;
    const { place, history, clockError } = answer.value;
    // What has just happened can be later than the clock here says.
    const now = Math.max(time.value + clockError, history.entries.at(-1)?.ts ?? 0);
    return { place, history, ...periodOf(place, now) };
  });
  return { shown, isLoading, failure, reload: () => void round.value++ };
}

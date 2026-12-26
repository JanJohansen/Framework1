import { computed, onScopeDispose, ref, shallowRef } from "vue";
import { addressOfOutput, clockText, dayText, momentText, type History, type OutputState, type Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";

const day = 86_400;
/** More than one for each pixel of a small graph would not be seen. F1 compacts the answer when there are more. */
const askedEntries = 200;
/** So many can come afterwards before the whole is asked for again, so that a dashboard that is open for months does not become slow. */
const mostEntries = 3 * askedEntries;

/** When something happened: only the time of day when it was today. */
export const whenText = (time: number) => (dayText(time) === dayText(Date.now()) ? clockText(time, "minutes") : momentText(time, "minutes"));

/** What an output is right now, also when it is an event or is only sent while somebody follows it. An event has a time and what it carried. Call it in `setup`. */
export function useOutputNow(object: string, output: string) {
  const f1 = useF1();
  const live = f1.subscribe(addressOfOutput(object, output)) as Subscription<OutputState | undefined>;
  const last = shallowRef<OutputState>();
  live.onEvent(({ data, ts }) => (last.value = { value: data, ts }));
  live.ready.catch(() => {});
  return computed(() => last.value ?? live.data);
}

/** The last day of an output, which goes on as it changes. `now` is the time of the server, whose clock can be another than that of this computer. Call it in `setup`. */
export function useLastDay(object: string, output: string) {
  const f1 = useF1();
  const history = shallowRef<History>();
  const now = ref(Date.now());
  let clockError = 0;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  let following: Subscription<History | undefined>;
  const tick = () => (now.value = Math.max(Date.now() + clockError, history.value?.entries.at(-1)?.ts ?? 0));

  function follow() {
    let isFirst = true;
    const own = f1.subscribe(addressOfOutput(object, output), { history: { seconds: day, maxEntries: askedEntries } }) as Subscription<History | undefined>;
    following = own;
    const show = () => {
      waiting = undefined;
      if (own !== following || !own.data) return;
      if (isFirst) clockError = own.data.to - Date.now();
      isFirst = false;
      history.value = own.data;
      tick();
      if (own.data.entries.length <= mostEntries) return;
      own.cancel();
      follow();
    };
    // Many values can come at once, and are drawn together.
    own.onChange(() => (waiting ??= setTimeout(show, 1000)));
    // What cannot be read is as what is not known.
    own.ready.then(show, () => {});
  }
  follow();
  // Long enough for the picture to move by about a pixel.
  const clock = setInterval(tick, 60_000);
  onScopeDispose(() => {
    clearInterval(clock);
    clearTimeout(waiting);
  });
  return { history, now, from: computed(() => now.value - day * 1000) };
}

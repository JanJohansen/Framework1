import { computed } from "vue";
import { textOf, type PortLine } from "./object-details.ts";
import { useShownObject } from "./use-shown-object.ts";

/**
 * What an output of the selected object says now, as text, and since when. An event says what happened last. An event and an on-demand value come from what
 * is followed, since the object does not keep them. Call it in `setup`.
 */
export function useReading(port: () => PortLine) {
  const shown = useShownObject();
  const following = computed(() => shown.followed.get(port().name));
  /** A choice has a name, and any other value is written as it is. */
  const textFor = (value: unknown) => port().choices?.get(value) ?? textOf(value);
  /** An event without data only says that it happened. */
  const textOfEvent = (data: unknown) => (data === undefined ? "happened" : textFor(data));
  const events = computed(() => following.value?.events ?? []);
  const reading = computed((): { text: string | undefined; time: number | undefined } => {
    if (!port().isFollowable) return { text: port().value, time: port().time };
    if (port().isEvent) return { text: events.value[0] && textOfEvent(events.value[0].data), time: events.value[0]?.ts };
    const state = following.value?.state;
    return { text: state?.value === undefined ? undefined : textFor(state.value), time: state?.ts };
  });
  return { reading, events, lost: computed(() => following.value?.lost ?? 0), textOfEvent };
}

import { computed } from "vue";
import { ownValueText } from "@f1/sdk";
import { textOf, type PortLine } from "./object-details.ts";
import { useShownObject } from "./use-shown-object.ts";

/**
 * What an output of the selected object says now, as text, and since when. An event says what happened last. An event and an on-demand value come from what
 * is followed, since the object does not keep them. Call it in `setup`.
 */
export function useReading(port: () => PortLine) {
  const shown = useShownObject();
  const following = computed(() => shown.followed.get(port().name));
  /** A plugin can say how its values are written, a choice has a name, and any other value is written as it is. */
  const textFor = (value: unknown) => ownValueText(value, port().valueType) ?? port().choices?.get(value) ?? textOf(value);
  /** An event without data only says that it happened. */
  const textOfEvent = (data: unknown) => (data === undefined ? "happened" : textFor(data));
  const events = computed(() => following.value?.events ?? []);
  const reading = computed((): { text: string | undefined; unit?: string; time: number | undefined } => {
    const { isFollowable, isEvent, isWrittenByPlugin, value, valueType, unit, time } = port();
    if (!isFollowable) return { text: value, unit: isWrittenByPlugin ? undefined : unit, time };
    const latest = isEvent ? events.value[0] && { value: events.value[0].data, ts: events.value[0].ts } : following.value?.state;
    const text = isEvent ? latest && textOfEvent(latest.value) : latest?.value === undefined ? undefined : textFor(latest.value);
    return { text, unit: ownValueText(latest?.value, valueType) === undefined ? unit : undefined, time: latest?.ts };
  });
  return { reading, events, lost: computed(() => following.value?.lost ?? 0), textOfEvent };
}

import { shallowRef, watch } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { speechVoice } from "../types/index.ts";

/** What the voice of the model itself is called, which is an empty text. */
export const ownVoice = "The model’s own";

/** The voices by their IDs, sorted by name. `keepVoiceNames` follows them, for all that shows a voice anywhere on the page. */
export const voiceNames = shallowRef<ReadonlyMap<string, string>>(new Map());

/** Follows what the voices are called. Call it in `setup` of something that is always on the page, once. */
export function keepVoiceNames(): void {
  const found = useF1().subscribe({ type: speechVoice }, ["name"]) as unknown as Subscription<Record<string, LiveObject> | undefined>;
  const names = () => Object.entries(found.data ?? {}).map(([id, { name }]) => [id, name ?? id] as const).sort(([, first], [, second]) => first.localeCompare(second));
  watch(names, (now) => (voiceNames.value = new Map(now)), { immediate: true });
}

/** What people call a voice. One that is gone has only its ID. */
export const voiceText = (id: string): string => (id === "" ? ownVoice : (voiceNames.value.get(id) ?? id));

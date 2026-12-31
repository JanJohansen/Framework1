import { shallowRef, watch, type ShallowRef } from "vue";
import type { LiveObject, Subscription, TypeReference } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { speechVoice, textToSpeech } from "../types/index.ts";

type Names = ReadonlyMap<string, string>;
/** What the voice of the model itself is called, which is an empty text. */
export const ownVoice = "The model’s own";
/** The same for a text to speech that nobody has chosen. */
export const noTextToSpeech = "Not chosen";

/** The voices by their IDs, sorted by name. `keepNames` subscribes to them, for all that shows a voice anywhere on the page. */
export const voiceNames = shallowRef<Names>(new Map());
/** The same for the instances of text to speech. */
export const textToSpeechNames = shallowRef<Names>(new Map());

/** Subscribes to what the voices and the instances of text to speech are called. Call it in `setup` of something that is always on the page, once. */
export function keepNames(): void {
  const f1 = useF1();
  function keep(type: TypeReference, kept: ShallowRef<Names>) {
    const found = f1.subscribe({ type }, ["name"]) as unknown as Subscription<Record<string, LiveObject> | undefined>;
    const names = () => Object.entries(found.data ?? {}).map(([id, { name }]) => [id, name ?? id] as const).sort(([, first], [, second]) => first.localeCompare(second));
    watch(names, (now) => (kept.value = new Map(now)), { immediate: true });
  }
  keep(speechVoice, voiceNames);
  keep(textToSpeech, textToSpeechNames);
}

const textOf = (names: ShallowRef<Names>, empty: string) => (id: string): string => (id === "" ? empty : (names.value.get(id) ?? id));
/** What people call a voice. One that is gone has only its ID. */
export const voiceText = textOf(voiceNames, ownVoice);
export const textToSpeechText = textOf(textToSpeechNames, noTextToSpeech);

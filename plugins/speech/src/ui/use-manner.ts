import { computed, type ComputedRef } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import type { Manner } from "../types/index.ts";
import { isUsable, useSpeech } from "./use-speech.ts";

/**
 * How something is said on a page: as a text to speech says it. `wanted` gives the ID of the one that is asked for, such as that of an agent. Without it, or when it has been removed, it is the default in the
 * settings of the plugin, and without that the first model that can be used, in English. It is the same in every browser. Call it in `setup`.
 */
export function useManner(wanted: () => string | undefined): ComputedRef<Manner> {
  const settings = useF1().subscribe("speech/settings") as Subscription<LiveObject | undefined>;
  const { speaking, models } = useSpeech();
  const find = (id: unknown) => speaking.value.find((each) => each.id === id);
  return computed(() => {
    const found = find(wanted()) ?? find(settings.data?.config?.textToSpeech);
    if (found) return { model: found.model, voice: found.voice, style: found.style, language: found.language };
    const able = models.value.filter(({ task }) => task === "speak");
    return { model: (able.find(isUsable) ?? able[0])?.id ?? "voxcpm", language: "en" };
  });
}

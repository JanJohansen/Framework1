import { shallowRef, watch } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { audioFile } from "../types/index.ts";

/** What is said where no file has been chosen, which is an empty text. */
export const noFile = "Not chosen";
/** The audio files by their IDs, sorted by name. `keepFileNames` subscribes to them, for all that shows a file anywhere on the page. */
export const fileNames = shallowRef<ReadonlyMap<string, string>>(new Map());

/** Subscribes to what the audio files are called. Call it in `setup` of something that is always on the page, once. */
export function keepFileNames(): void {
  const f1 = useF1();
  const found = f1.subscribe({ type: audioFile }, ["name"]) as unknown as Subscription<Record<string, LiveObject> | undefined>;
  const names = () => Object.entries(found.data ?? {}).map(([id, { name }]) => [id, name ?? id] as const).sort(([, first], [, second]) => first.localeCompare(second));
  watch(names, (now) => (fileNames.value = new Map(now)), { immediate: true });
}

/** What people call a file. One that is gone has only its ID. */
export const fileText = (id: string): string => (id === "" ? noFile : (fileNames.value.get(id) ?? id));

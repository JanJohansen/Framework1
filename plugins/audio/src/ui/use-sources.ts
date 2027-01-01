import { computed, ref, watch, type ComputedRef, type Ref } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { managerId, musicStart, soundsStart } from "../types/index.ts";
import { folderText } from "./source-text.ts";

/** The files that can be played, in the groups of the list: the sounds, and the music by its folders. */
export interface SourceGroup {
  readonly title: string;
  readonly sources: readonly string[];
}

/** The music is read when the component comes, and when another music folder is used, since a folder on the computer tells nobody that it has changed. `folder` leaves out what is not in it. Call it in `setup`. */
export function useSources(folder: () => string = () => ""): { /** Those that a player can play, with the folders in the music folder. */ readonly folders: ComputedRef<readonly string[]>; readonly groups: ComputedRef<readonly SourceGroup[]>; readonly isLoaded: Readonly<Ref<boolean>> } {
  const f1 = useF1();
  const manager = f1.subscribe(managerId) as Subscription<LiveObject | undefined>;
  const music = ref<readonly string[]>([]);
  const isLoaded = ref(false);
  const isIn = (source: string) => source.startsWith(folder());
  watch(
    () => manager.data?.outputs?._musicFolder?.value,
    async (_now, _before, onCleanup) => {
      let isLatest = true;
      onCleanup(() => (isLatest = false));
      const found = await (f1.call(`${managerId}:calls.listMusic`, {}) as Promise<string[]>).catch(() => undefined);
      await manager.ready;
      if (!isLatest) return;
      if (found) music.value = found;
      isLoaded.value = true;
    },
    { immediate: true },
  );

  const groups = computed(() => {
    const sounds = ((manager.data?.outputs?._sounds?.value ?? []) as { source: string }[]).map(({ source }) => source).filter(isIn);
    const folders = new Map<string, string[]>();
    for (const source of music.value.filter(isIn)) {
      const title = folderText(source.slice(0, source.lastIndexOf("/") + 1));
      folders.set(title, [...(folders.get(title) ?? []), source]);
    }
    return [{ title: "Sounds", sources: sounds }, ...[...folders].map(([title, sources]) => ({ title, sources }))].filter(({ sources }) => sources.length > 0);
  });
  const allFolders = computed(() => {
    const found = new Set([soundsStart, musicStart]);
    for (const source of music.value) {
      const parts = source.split("/").slice(0, -1);
      for (let depth = 2; depth <= parts.length; depth++) found.add(`${parts.slice(0, depth).join("/")}/`);
    }
    return [...found];
  });
  return { groups, folders: allFolders, isLoaded };
}

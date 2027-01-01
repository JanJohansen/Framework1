import { computed, ref, type ComputedRef, type Ref } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { managerId } from "../types/index.ts";

/** The files that can be played, in the groups of the list: the sounds, and the music by its folders. */
export interface SourceGroup {
  readonly title: string;
  readonly sources: readonly string[];
}

/** The music is read once, when the component comes, since a folder on the computer tells nobody that it has changed. Call it in `setup`. */
export function useSources(): { readonly groups: ComputedRef<readonly SourceGroup[]>; readonly isLoaded: Readonly<Ref<boolean>> } {
  const f1 = useF1();
  const manager = f1.subscribe(managerId) as Subscription<LiveObject | undefined>;
  const music = ref<readonly string[]>([]);
  const isLoaded = ref(false);
  const musicRead = (f1.call(`${managerId}:calls.listMusic`, {}) as Promise<string[]>).then((found) => (music.value = found), () => {});
  void Promise.all([manager.ready, musicRead]).then(() => (isLoaded.value = true));

  const groups = computed(() => {
    const sounds = ((manager.data?.outputs?._sounds?.value ?? []) as { source: string }[]).map(({ source }) => source);
    const folders = new Map<string, string[]>();
    for (const source of music.value) {
      // Such as "Music / Jazz".
      const title = ["Music", ...source.split("/").slice(1, -1)].join(" / ");
      folders.set(title, [...(folders.get(title) ?? []), source]);
    }
    return [{ title: "Sounds", sources: sounds }, ...[...folders].map(([title, sources]) => ({ title, sources }))].filter(({ sources }) => sources.length > 0);
  });
  return { groups, isLoaded };
}

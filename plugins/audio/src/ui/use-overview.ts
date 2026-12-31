import { computed, onScopeDispose, shallowReactive, watch, type ComputedRef } from "vue";
import { linkType, type LiveObject, type Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { drawnTypes, overviewOf, type Overview, type OverviewLink, type OverviewObject } from "./overview.ts";

/** The outputs that the overview shows, of all types together. An object has only some of them. */
const shownOutputs = ["error", "isTalking", "isActive", "isReplying", "device", "isPlaying", "_members", "isListening", "isSpeaking", "model", "state"];

/** Subscribes to all that the overview draws, for as long as the component is there. Call it in `setup`. */
export function useOverview(): { readonly isLoaded: ComputedRef<boolean>; readonly overview: ComputedRef<Overview> } {
  const f1 = useF1();
  type Found = Subscription<Record<string, LiveObject> | undefined>;
  const types = drawnTypes.map((type) => ({ type, found: f1.subscribe({ type }, ["name", ...shownOutputs.map((output) => `outputs.${output}`)]) as unknown as Found }));
  const links = f1.subscribe({ type: linkType }, ["from", "to", "tags", "outputs.error", "outputs.disabled"]) as unknown as Found;
  const loaded = shallowReactive({ isDone: false });
  void Promise.all([...types, { found: links }].map(({ found }) => found.ready)).then(() => (loaded.isDone = true));

  const objects = computed(() =>
    types.flatMap(({ type, found }) =>
      Object.entries(found.data ?? {}).map(([id, { name, outputs }]): OverviewObject => ({
        id, name: name ?? id, type, problems: (outputs?.error?.value as string[] | undefined) ?? [], values: Object.fromEntries(Object.entries(outputs ?? {}).map(([output, state]) => [output, state?.value])),
      })),
    ),
  );
  const idOf = (address: string) => address.slice(0, address.indexOf(":"));
  /** Only those with audio at one end, since a home has many others. */
  const relevant = computed(() => {
    const ids = new Set(objects.value.map(({ id }) => id));
    return Object.entries(links.data ?? {}).filter(([, { from, to, outputs }]) => from && to && outputs?.disabled?.value !== true && (ids.has(idOf(from)) || ids.has(idOf(to))));
  });

  /** What is subscribed to one by one: the flows and the other objects at the ends of the links, and those links that carry events, with when they did. */
  const single = shallowReactive(new Map<string, Subscription<LiveObject | undefined>>());
  const wanted = computed(() => {
    const ids = new Set(objects.value.map(({ id }) => id));
    const found = new Map<string, readonly string[]>();
    for (const [id, { from, to, tags }] of relevant.value) {
      for (const end of [idOf(from!), idOf(to!)]) if (!ids.has(end)) found.set(end, ["name", "type"]);
      for (const flow of flowsOf(tags)) found.set(flow, ["name", "type"]);
      if (!to!.includes(":inputs.a") && !to!.includes(":inputs.reply")) found.set(id, ["outputs.value"]);
    }
    return found;
  });
  watch(
    wanted,
    (now) => {
      for (const [id, fields] of now) if (!single.has(id)) single.set(id, f1.subscribe(id, fields as never) as unknown as Subscription<LiveObject | undefined>);
      for (const [id, subscription] of single) {
        if (now.has(id)) continue;
        subscription.cancel();
        single.delete(id);
      }
    },
    { immediate: true },
  );
  onScopeDispose(() => single.clear());

  const overview = computed(() => {
    const others = new Map([...single].flatMap(([id, { data }]) => (data ? [[id, { name: data.name ?? id, type: data.type?.[0] ?? "" }] as const] : [])));
    const shown = relevant.value.map(([id, { from, to, tags, outputs }]): OverviewLink => ({
      id, from: from!, to: to!, flow: flowsOf(tags)[0], problem: (outputs?.error?.value as string[] | undefined)?.[0], carriedAt: single.get(id)?.data?.outputs?.value?.ts,
    }));
    return overviewOf({ objects: objects.value, links: shown, others });
  });
  return { isLoaded: computed(() => loaded.isDone), overview };
}

const flowsOf = (tags: LiveObject["tags"] | undefined): readonly string[] => (tags as Record<string, readonly string[]> | undefined)?.flow ?? [];

import { computed, effectScope, onScopeDispose, ref, shallowReactive, shallowRef, watch, type EffectScope } from "vue";
import { appFrom, type Described, type LiveObject, type Scope, type Subscription } from "@f1/sdk";
import type { KnownObject } from "./node-view.ts";

/** The objects that a flow graph refers to, with their values and what they are described as. Each is followed only while the flow graph has it. */
export interface KnownObjects {
  /** What a node needs to be drawn. It changes when the object does, but not with every value. */
  get(id: string): KnownObject | undefined;
  /** The object as it is now, with its values. */
  live(id: string): LiveObject | undefined;
}

interface Followed {
  readonly scope: EffectScope;
  readonly live: Subscription<LiveObject | undefined>;
  readonly known: { readonly value: KnownObject };
}

/** Call it in `setup`. `ids` gives the objects that are needed now. */
export function useKnownObjects(f1: Scope, ids: () => readonly string[]): KnownObjects {
  const app = appFrom(f1);
  const followed = shallowReactive(new Map<string, Followed>());

  function follow(id: string): Followed {
    const scope = effectScope(true);
    return scope.run((): Followed => {
      const inner = f1.scope();
      onScopeDispose(inner.close);
      const live = inner.subscribe(id) as Subscription<LiveObject | undefined>;
      const isLoaded = ref(false);
      live.ready.then(() => (isLoaded.value = true));
      const described = shallowRef<Described>();
      const mainPorts = shallowRef<ReadonlySet<string>>(new Set());
      // As texts, so that a new value of the lamp does not draw everything again.
      const whatItIs = computed(() => JSON.stringify([live.data?.type, live.data?.definition]));
      const whatItIsCalled = computed(() => JSON.stringify(live.data && { name: live.data.name, tags: live.data.tags, userTags: live.data.userTags }));
      let isLatest = {};
      watch(
        whatItIs,
        async () => {
          if (!live.data) return;
          const own = (isLatest = {});
          const [result, main] = await Promise.all([f1.describe(id).catch(() => undefined), portsOfSharedTypes(f1, live.data.type)]);
          if (own !== isLatest) return;
          described.value = result;
          mainPorts.value = main;
        },
        { immediate: true },
      );
      const known = computed((): KnownObject => {
        const called = whatItIsCalled.value === undefined ? undefined : (JSON.parse(whatItIsCalled.value) as LiveObject);
        return { object: called, described: described.value, mainPorts: mainPorts.value, isLoaded: isLoaded.value, groupBy: app.groupBy };
      });
      return { scope, live, known };
    })!;
  }

  watch(
    () => [...new Set(ids())].sort().join("\n"),
    (joined) => {
      const wanted = new Set(joined === "" ? [] : joined.split("\n"));
      for (const [id, { scope }] of followed) {
        if (wanted.has(id)) continue;
        scope.stop();
        followed.delete(id);
      }
      for (const id of wanted) if (!followed.has(id)) followed.set(id, follow(id));
    },
    { immediate: true },
  );
  onScopeDispose(() => followed.forEach(({ scope }) => scope.stop()));

  return { get: (id) => followed.get(id)?.known.value, live: (id) => followed.get(id)?.live.data };
}

/** The addresses of the ports that the shared types describe, such as `dimmable-light@1`. The name of a type that belongs to a plugin has a dot. */
async function portsOfSharedTypes(f1: Scope, types: readonly string[]): Promise<Set<string>> {
  const shared = types.filter((name) => !name.includes("."));
  const definitions = await Promise.all(shared.map((name) => f1.get(`type/${name}:definition`).catch(() => undefined)));
  return new Set(
    definitions.flatMap((definition) =>
      ["inputs", "calls", "outputs"].flatMap((part) => Object.keys((definition as Record<string, object> | undefined)?.[part] ?? {}).map((name) => `${part}.${name}`)),
    ),
  );
}

import { computed, ref } from "vue";
import { appFrom, compareNames, systemObjectsFrom, tagFilters, typeNamesFrom, type ObjectSummary, type Scope } from "@f1/sdk";
import { boardTypeName } from "../types/layout.ts";

/** What F1 needs for itself, and dashboards. */
const notListed: readonly string[] = ["type@1", "value-type@1", "client@1", "plugin@1", "recording-policy@1", "history@1", "link@1", "dashboard.dashboards@1", boardTypeName];

/** Every object that can be on a card, also those that are offline, sorted by name. Call it in `setup`. */
export function useObjectList(f1: Scope) {
  const all = f1.subscribe({ online: [true, false] });
  const isLoaded = ref(false);
  all.ready.then(() => (isLoaded.value = true));
  const nameOf = (id: string) => (all.data[id] as ObjectSummary | undefined)?.name ?? id.slice(id.lastIndexOf("/") + 1);
  const app = appFrom(f1);
  const listed = computed(() => (Object.values(all.data) as ObjectSummary[]).filter(({ type }) => !type.some((name) => notListed.includes(name))).sort((first, second) => compareNames(nameOf(first.id), nameOf(second.id))));
  return {
    isLoaded,
    /** Everything that F1 has, also what cannot be on a card, such as links. */
    all: computed(() => Object.values(all.data) as ObjectSummary[]),
    nameOf,
    typeNames: typeNamesFrom(f1),
    has: (id: string) => all.data[id] !== undefined,
    listed,
    /** Whether something is only there for F1 or a plugin to work, so that the user must ask for it. */
    isSystem: systemObjectsFrom(f1),
    app,
    /** The tags that these objects can be filtered and grouped by. */
    tagFilters: computed(() => tagFilters(listed.value, { first: app.groupBy, all: Object.values(all.data) as ObjectSummary[] })),
  };
}
export type ObjectList = ReturnType<typeof useObjectList>;

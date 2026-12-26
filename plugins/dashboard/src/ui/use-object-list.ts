import { computed, ref } from "vue";
import type { ObjectSummary, Scope } from "@f1/sdk";
import { boardTypeName } from "../types/layout.ts";

/** What F1 needs for itself, and dashboards. */
const notListed: readonly string[] = ["type@1", "value-type@1", "client@1", "plugin@1", "recording-policy@1", "history@1", "link@1", "dashboard.dashboards@1", boardTypeName];

/** Every object that can be on a card, also those that are offline, sorted by name. Call it in `setup`. */
export function useObjectList(f1: Scope) {
  const all = f1.subscribe({ online: [true, false] });
  const isLoaded = ref(false);
  all.ready.then(() => (isLoaded.value = true));
  const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  const nameOf = (id: string) => (all.data[id] as ObjectSummary | undefined)?.name ?? id.slice(id.lastIndexOf("/") + 1);
  return {
    isLoaded,
    nameOf,
    listed: computed(() => (Object.values(all.data) as ObjectSummary[]).filter(({ type }) => !type.some((name) => notListed.includes(name))).sort((first, second) => compare(nameOf(first.id), nameOf(second.id)))),
  };
}
export type ObjectList = ReturnType<typeof useObjectList>;

/** The rooms of an object, those that a user has given it too. */
export const roomsOf = ({ tags, userTags }: Pick<ObjectSummary, "tags" | "userTags">) => [...new Set([...(tags?.room ?? []), ...(userTags?.room ?? [])])];

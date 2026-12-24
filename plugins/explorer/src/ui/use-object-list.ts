import { computed, reactive, ref, watch, type Ref } from "vue";
import { filterRows, groupsOf, linkKeysOf, type FilterGroup, type Query } from "./filters.ts";
import type { LinkGroup } from "./links.ts";
import type { ObjectRow } from "./objects.ts";

/** The list draws only the first rows, since drawing thousands on each keystroke would be slow. The user shows more with a button. */
const pageSize = 200;

/**
 * The list of objects with its search and filters, which start empty. The view keeps it, and not the panel that draws it, so that it is
 * the same when the user comes back from another part of the Explorer. It is made with `useObjectList`.
 */
export interface ObjectList {
  search: string;
  /** The filters that can be chosen, with how many objects each gives. */
  readonly groups: FilterGroup[];
  /** The objects that match, as many of them as are drawn. */
  readonly displayed: ObjectRow[];
  /** How many match and how many there are. After `showOnly`, there are only the ones of its group. */
  readonly matchCount: number;
  readonly count: number;
  readonly isFiltered: boolean;
  /** How many the button for more would add. 0 when all are drawn. */
  readonly nextCount: number;
  /** The title of the group of links that the list is limited to. */
  readonly limitedTo: string | undefined;
  /** Chooses a value of a group, or leaves it when it is chosen already. Values in a group are alternatives. */
  toggle(key: string, value: string): void;
  clear(): void;
  showMore(): void;
  /** Shows only the objects of a group of links, until `showAll`. It stays when another object is selected. */
  showOnly(group: LinkGroup): void;
  showAll(): void;
  /** Shows exactly what an owner has. */
  showOwnedBy(owner: string): void;
}

/** Makes the list for the rows of all objects. Call it in `setup`. */
export function useObjectList(rows: Readonly<Ref<ObjectRow[]>>): ObjectList {
  const search = ref("");
  const selection = ref<Record<string, string[]>>({});
  const limitedTo = ref<{ title: string; ids: ReadonlySet<string> }>();
  const limit = ref(pageSize);

  const scope = computed(() => {
    const only = limitedTo.value;
    return only === undefined ? rows.value : rows.value.filter(({ id }) => only.ids.has(id));
  });
  const query = computed<Query>(() => ({ selection: selection.value, search: search.value }));
  const links = computed(() => linkKeysOf(rows.value));
  const matching = computed(() => filterRows(scope.value, query.value));
  watch([query, limitedTo], () => (limit.value = pageSize));

  function clear() {
    selection.value = {};
    search.value = "";
  }

  return reactive({
    search,
    groups: computed(() => groupsOf(scope.value, query.value, links.value)),
    displayed: computed(() => matching.value.slice(0, limit.value)),
    matchCount: computed(() => matching.value.length),
    count: computed(() => scope.value.length),
    isFiltered: computed(() => search.value.trim() !== "" || Object.values(selection.value).some((values) => values.length > 0)),
    nextCount: computed(() => Math.max(0, Math.min(pageSize, matching.value.length - limit.value))),
    limitedTo: computed(() => limitedTo.value?.title),
    toggle(key: string, value: string) {
      const chosen = selection.value[key] ?? [];
      selection.value = { ...selection.value, [key]: chosen.includes(value) ? chosen.filter((other) => other !== value) : [...chosen, value] };
    },
    clear,
    showMore: () => void (limit.value += pageSize),
    showOnly({ title, ids }: LinkGroup) {
      clear();
      limitedTo.value = { title, ids: new Set(ids) };
    },
    showAll: () => void (limitedTo.value = undefined),
    showOwnedBy(owner: string) {
      clear();
      selection.value = { owner: [owner] };
      limitedTo.value = undefined;
    },
  });
}

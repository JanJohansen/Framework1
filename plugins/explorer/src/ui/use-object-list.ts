import { computed, reactive, ref, watch, type Ref } from "vue";
import type { ChosenFilters, Filter } from "@f1/sdk/vue";
import { filterRows, groupsOf, linkKeysOf, type Query } from "./filters.ts";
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
  readonly groups: Filter[];
  /** What is chosen in them. Values in one filter are alternatives. */
  chosen: ChosenFilters;
  /** Whether the system objects are listed too. A search and a list that is limited always have them. */
  showsSystem: boolean;
  /** How many system objects there are, and whether they are listed anyway now. */
  readonly systemCount: number;
  readonly mustShowSystem: boolean;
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
  clear(): void;
  showMore(): void;
  /** Shows only the objects of a group of links, until `showAll`. It stays when another object is selected. */
  showOnly(group: LinkGroup): void;
  showAll(): void;
  /** Shows exactly what an owner has. */
  showOwnedBy(owner: string): void;
}

/** Makes the list for the rows of all objects. `groupBy` is the tag that the app groups by, which is the first filter. Call it in `setup`. */
export function useObjectList(rows: Readonly<Ref<ObjectRow[]>>, groupBy?: string): ObjectList {
  const search = ref("");
  const selection = ref<ChosenFilters>({});
  const limitedTo = ref<{ title: string; ids: ReadonlySet<string> }>();
  const limit = ref(pageSize);
  const showsSystem = ref(false);
  const isSearching = computed(() => search.value.trim() !== "");

  const scope = computed(() => {
    const only = limitedTo.value;
    if (only !== undefined) return rows.value.filter(({ id }) => only.ids.has(id));
    return showsSystem.value || isSearching.value ? rows.value : rows.value.filter(({ isSystem }) => !isSystem);
  });
  const query = computed<Query>(() => ({ selection: selection.value, search: search.value }));
  const links = computed(() => linkKeysOf(rows.value));
  const matching = computed(() => filterRows(scope.value, query.value));
  watch([query, limitedTo, showsSystem], () => (limit.value = pageSize));

  function clear() {
    selection.value = {};
    search.value = "";
  }

  return reactive({
    search,
    groups: computed(() => groupsOf(scope.value, query.value, { links: links.value, groupBy })),
    chosen: selection,
    showsSystem,
    systemCount: computed(() => rows.value.filter(({ isSystem }) => isSystem).length),
    mustShowSystem: computed(() => isSearching.value || limitedTo.value !== undefined),
    displayed: computed(() => matching.value.slice(0, limit.value)),
    matchCount: computed(() => matching.value.length),
    count: computed(() => scope.value.length),
    isFiltered: computed(() => isSearching.value || Object.values(selection.value).some((values) => values.length > 0)),
    nextCount: computed(() => Math.max(0, Math.min(pageSize, matching.value.length - limit.value))),
    limitedTo: computed(() => limitedTo.value?.title),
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
      showsSystem.value = true;
    },
  });
}

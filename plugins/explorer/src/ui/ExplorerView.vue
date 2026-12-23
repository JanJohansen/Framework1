<script setup lang="ts">
/**
 * The Objects part of the Explorer: every object that exists, filtered by the groups on the left and by the search in the
 * toolbar. The filters and the search start empty each time the view is opened, so that a forgotten one cannot hide objects.
 */
import { computed, ref, watch } from "vue";
import { useViewPath, ViewTemplate } from "@f1/sdk/vue";
import ObjectDetails from "./ObjectDetails.vue";
import ObjectFilters from "./ObjectFilters.vue";
import ObjectTable from "./ObjectTable.vue";
import { filterRows, groupsOf, type Query } from "./filters.ts";
import type { LinkGroup } from "./links.ts";
import { useObjects } from "./use-objects.ts";

/** The ID of the selected object, which is the part of the web address that belongs to this view. */
const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const { rows, isLoaded } = useObjects();
const showsDetails = ref(true);
// Also when the user has closed the panel, since an object is selected in order to see it.
watch(() => path, () => (showsDetails.value = true));
const selectedName = computed(() => rows.value.find(({ id }) => id === path)?.name ?? path);
function select(id: string) {
  changePath(id);
}
/**
 * The objects of a list of links that was shown in full, with the title of the list. While it is set, the table has only these
 * objects. The button above the table takes it away. It stays when the selection changes, so that the list is still there.
 */
const listed = ref<{ title: string; ids: ReadonlySet<string> }>();
function showAll({ title, ids }: LinkGroup) {
  listed.value = { title, ids: new Set(ids) };
}
/** The objects that the table, the groups and the search work on: all of them, or the ones of a list that was shown in full. */
const scope = computed(() => {
  const current = listed.value;
  return current === undefined ? rows.value : rows.value.filter(({ id }) => current.ids.has(id));
});
const selection = ref<Record<string, string[]>>({});
const search = ref("");
const query = computed<Query>(() => ({ selection: selection.value, search: search.value }));
const groups = computed(() => groupsOf(scope.value, query.value));
const shown = computed(() => filterRows(scope.value, query.value));
/** The table draws only the first rows, since drawing thousands on each keystroke would be slow. The user shows more with a button. */
const pageSize = 200;
const limit = ref(pageSize);
watch([query, listed], () => (limit.value = pageSize));
const displayed = computed(() => shown.value.slice(0, limit.value));
const isFiltered = computed(() => search.value.trim() !== "" || Object.values(selection.value).some((values) => values.length > 0));

/** Chooses a value of a group, or leaves it when it is chosen already. Values in a group are alternatives. */
function toggle(key: string, value: string) {
  const chosen = selection.value[key] ?? [];
  const next = chosen.includes(value) ? chosen.filter((other) => other !== value) : [...chosen, value];
  selection.value = { ...selection.value, [key]: next };
}

function clear() {
  selection.value = {};
  search.value = "";
}

const plural = (count: number) => (count === 1 ? "object" : "objects");
</script>

<template>
  <ViewTemplate v-model:right-open="showsDetails" title="Explorer" left-title="Filters" :right-title="path === undefined ? undefined : selectedName">
    <template v-if="isLoaded && groups.length > 0" #left>
      <ObjectFilters :groups="groups" @toggle="toggle" />
    </template>
    <template v-if="isLoaded" #toolbar>
      <input v-model="search" type="search" aria-label="Search objects" placeholder="Search by name, ID, type, tag or owner" />
      <button type="button" :disabled="!isFiltered" @click="clear">Clear filters</button>
    </template>
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="scope.length === 0">There are no objects.</p>
    <p v-else-if="shown.length === 0">No object matches. <button type="button" class="quiet" @click="clear">Clear the filters</button></p>
    <template v-else>
      <p v-if="listed" class="listed">
        Showing the {{ listed.ids.size }} objects of “{{ listed.title }}”. <button type="button" class="quiet" @click="listed = undefined">Show all objects</button>
      </p>
      <ObjectTable :rows="displayed" :selected="path" @select="select" />
      <p v-if="shown.length > displayed.length" class="more">
        <button type="button" @click="limit += pageSize">Show {{ Math.min(pageSize, shown.length - displayed.length) }} more</button>
      </p>
    </template>
    <template v-if="path !== undefined" #right>
      <ObjectDetails :key="path" :id="path" :rows="rows" @select="select" @show-all="showAll" />
    </template>
    <template v-if="isLoaded" #footer>
      {{ displayed.length === scope.length ? scope.length : `${displayed.length} of ${scope.length}` }} {{ plural(scope.length) }}
    </template>
  </ViewTemplate>
</template>

<style scoped>
p {
  margin: 0;
  padding: 0.75rem 1rem;
}

.more {
  padding-inline: 1rem;
}

.listed {
  color: var(--f1-quiet);
}

input[type="search"] {
  flex: 1;
  max-width: 28rem;
  min-width: 0;
}
</style>

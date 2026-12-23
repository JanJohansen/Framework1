<script setup lang="ts">
/**
 * The Objects part of the Explorer: every object that exists, filtered by the groups on the left and by the search in the
 * toolbar. The filters and the search start empty each time the view is opened, so that a forgotten one cannot hide objects.
 */
import { computed, ref, watch } from "vue";
import { ViewTemplate } from "@f1/sdk/vue";
import ObjectFilters from "./ObjectFilters.vue";
import ObjectTable from "./ObjectTable.vue";
import { filterRows, groupsOf, type Query } from "./filters.ts";
import { useObjects } from "./use-objects.ts";

const { rows, isLoaded } = useObjects();
const selection = ref<Record<string, string[]>>({});
const search = ref("");
const query = computed<Query>(() => ({ selection: selection.value, search: search.value }));
const groups = computed(() => groupsOf(rows.value, query.value));
const shown = computed(() => filterRows(rows.value, query.value));
/** The table draws only the first rows, since drawing thousands on each keystroke would be slow. The user shows more with a button. */
const pageSize = 200;
const limit = ref(pageSize);
watch(query, () => (limit.value = pageSize));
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
  <ViewTemplate title="Explorer" left-title="Filters">
    <template v-if="isLoaded && groups.length > 0" #left>
      <ObjectFilters :groups="groups" @toggle="toggle" />
    </template>
    <template v-if="isLoaded" #toolbar>
      <input v-model="search" type="search" aria-label="Search objects" placeholder="Search by name, ID, type, tag or owner" />
      <button type="button" :disabled="!isFiltered" @click="clear">Clear filters</button>
    </template>
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="rows.length === 0">There are no objects.</p>
    <p v-else-if="shown.length === 0">No object matches. <button type="button" class="quiet" @click="clear">Clear the filters</button></p>
    <template v-else>
      <ObjectTable :rows="displayed" />
      <p v-if="shown.length > displayed.length" class="more">
        <button type="button" @click="limit += pageSize">Show {{ Math.min(pageSize, shown.length - displayed.length) }} more</button>
      </p>
    </template>
    <template v-if="isLoaded" #footer>
      {{ displayed.length === rows.length ? rows.length : `${displayed.length} of ${rows.length}` }} {{ plural(rows.length) }}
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

input[type="search"] {
  flex: 1;
  max-width: 28rem;
  min-width: 0;
}
</style>

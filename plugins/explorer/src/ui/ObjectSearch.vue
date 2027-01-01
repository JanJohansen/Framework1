<script setup lang="ts">
/**
 * The search of the top bar's window: a field that is ready to type in, and the first objects that match, the same way as the field
 * above the list. Choosing one opens it in the Explorer and closes the window. The objects are followed only while this is shown.
 */
import { computed, onMounted, ref, useTemplateRef } from "vue";
import { ProgressText, useOpenView } from "@f1/sdk/vue";
import { filterRows, searchHint } from "./filters.ts";
import { useObjects } from "./use-objects.ts";

/** How many matches are listed. A search for more is the way to find the rest. */
const shownLimit = 20;

const { close } = defineProps<{ close: () => void }>();
const openView = useOpenView();
const { rows, isLoaded } = useObjects();
const search = ref("");
const found = computed(() => filterRows(rows.value, { selection: {}, search: search.value }));
const shown = computed(() => found.value.slice(0, shownLimit));
const field = useTemplateRef<HTMLInputElement>("field");
onMounted(() => field.value?.focus());

function choose(id: string) {
  openView("explorer", id);
  close();
}
</script>

<template>
  <div class="search">
    <input ref="field" v-model="search" type="search" aria-label="Search objects" placeholder="Search by name, ID, type, tag or owner" :title="searchHint" />
    <p v-if="!isLoaded"><ProgressText text="Loading" /></p>
    <p v-else-if="found.length === 0">No object matches.</p>
    <ul v-else>
      <li v-for="row in shown" :key="row.id">
        <button type="button" class="quiet choose" @click="choose(row.id)">
          <span class="name">{{ row.name }}</span>
          <span class="owner">{{ row.owner }}</span>
        </button>
      </li>
    </ul>
    <p v-if="found.length > shown.length" class="more">{{ shown.length }} of {{ found.length }} shown. Search for more to narrow it down.</p>
  </div>
</template>

<style scoped>
.search {
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 2);
  min-width: min(22rem, 80vw);
  padding: calc(var(--f1-step) * 3);
}

input {
  width: 100%;
}

p,
ul {
  margin: 0;
}

ul {
  list-style: none;
  max-height: 60vh;
  overflow-y: auto;
  padding: 0;
}

.choose {
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-step) calc(var(--f1-step) * 2.5);
  justify-content: space-between;
  width: 100%;
}

.name {
  overflow-wrap: anywhere;
}

.owner,
.more {
  color: var(--f1-quiet);
}
</style>

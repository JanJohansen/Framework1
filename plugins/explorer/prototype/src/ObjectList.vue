<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { objects, type F1Object } from "./data.ts";
import { kit } from "./settings.ts";

defineProps<{ selected: string }>();
const emit = defineEmits<{ select: [id: string] }>();
const search = ref("");
const chosen = reactive<Record<string, string[]>>({ Room: [], Integration: [], Type: [] });
const valueOf: Record<string, (object: F1Object) => string | undefined> = { Room: ({ room }) => room, Integration: ({ integration }) => integration, Type: ({ type }) => type };
const filters = Object.entries(valueOf).map(([label, read]) => {
  const counts = new Map<string, number>();
  for (const object of objects) { const value = read(object); if (value) counts.set(value, (counts.get(value) ?? 0) + 1); }
  return { label, options: [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value)) };
});
const matches = computed(() => objects.filter((object) =>
  `${object.name} ${object.id} ${object.room ?? ""}`.toLowerCase().includes(search.value.toLowerCase()) && filters.every(({ label }) => !chosen[label]!.length || chosen[label]!.includes(valueOf[label]!(object) ?? ""))));
/** What is connected through another object comes right after it, and is moved in. */
const rows = computed(() => {
  const shown = new Set(matches.value.map(({ id }) => id));
  const sorted = [...matches.value].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  return sorted.filter(({ via }) => !via || !shown.has(via)).flatMap((object) => [{ object, isInside: false }, ...sorted.filter(({ via }) => via === object.id).map((inner) => ({ object: inner, isInside: true }))]);
});
const isFiltered = computed(() => search.value !== "" || Object.values(chosen).some((values) => values.length));
function clear() { search.value = ""; for (const label in chosen) chosen[label] = []; }
</script>

<template>
  <section class="list" aria-label="Objects">
    <header>
      <input v-model="search" type="search" placeholder="Search by name, room or ID" aria-label="Search" />
      <div class="filters">
        <component :is="kit.Filter" v-for="filter in filters" :key="filter.label" v-model="chosen[filter.label]!" :label="filter.label" :options="filter.options" />
        <button v-if="isFiltered" type="button" class="plain" @click="clear">Clear</button>
      </div>
    </header>
    <ul>
      <li v-for="{ object, isInside } in rows" :key="object.id">
        <button type="button" :class="{ inside: isInside }" :aria-current="object.id === selected || undefined" @click="emit('select', object.id)">
          <i class="dot" :class="{ off: !object.online }" :title="object.online ? 'Online' : 'Offline'" />
          <span class="names"><b>{{ object.name }}</b><small>{{ object.room ?? object.type }}</small></span>
        </button>
      </li>
      <li v-if="rows.length === 0" class="none">Nothing matches. <button type="button" class="plain" @click="clear">Clear the search and filters</button></li>
    </ul>
    <footer>{{ matches.length }} of {{ objects.length }} objects</footer>
  </section>
</template>

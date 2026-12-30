<script setup lang="ts">
/** The view of the plugin with its parts. Which one is open is in the web address, such as `#/orchestrator/teams`. */
import { computed } from "vue";
import { useViewPath, ViewTemplate } from "@f1/sdk/vue";
import { parts, placeIn } from "./address.ts";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const open = computed(() => parts.find((part) => part.path === placeIn(path).part)!);
</script>

<template>
  <ViewTemplate title="Agents">
    <template #toolbar>
      <div class="parts" role="group" aria-label="Part">
        <button v-for="part in parts" :key="part.path" type="button" :title="part.about" :aria-pressed="open === part" :class="{ selected: open === part }" @click="changePath(part.path)">{{ part.name }}</button>
      </div>
    </template>
    <section class="card" :aria-label="open.name">
      <h2 class="card-heading">{{ open.name }}</h2>
      <p>There are no agents yet. {{ open.about }} will be here.</p>
    </section>
  </ViewTemplate>
</template>

<style scoped>
.parts { display: flex; flex-wrap: wrap; gap: 0.25rem; }
.selected { background: var(--f1-selected); outline: 1px solid var(--f1-accent); }
section p { color: var(--f1-quiet); margin: 1rem; }
</style>

<script setup lang="ts">
/** A part of the panel at the right that the user can fold together. The browser remembers whether it is open, by its name. What is in it exists only while it is. */
import { useRemembered } from "./remembered.ts";

const { name, startsOpen = false } = defineProps<{ name: string; title: string; startsOpen?: boolean }>();
const isOpen = useRemembered(`shows-${name}`, startsOpen);
</script>

<template>
  <details :aria-label="title" :open="isOpen" @toggle="(event) => (isOpen = (event.currentTarget as HTMLDetailsElement).open)">
    <summary>{{ title }}</summary>
    <div v-if="isOpen" class="inside"><slot /></div>
  </details>
</template>

<style scoped>
summary {
  align-items: center;
  color: var(--f1-text);
  cursor: pointer;
  display: flex;
  font-size: 0.9rem;
  font-weight: 550;
  gap: 0.4rem;
  list-style: none;
  min-height: var(--f1-control);
}

summary::-webkit-details-marker {
  display: none;
}

summary::before {
  color: var(--f1-quiet);
  content: "▸";
  width: 0.8rem;
}

[open] > summary::before {
  content: "▾";
}

.inside {
  display: grid;
  gap: 0.75rem;
  grid-template-columns: minmax(0, 1fr);
}
</style>

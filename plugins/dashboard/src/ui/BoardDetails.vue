<script setup lang="ts">
/** What can be changed about the dashboard itself, which is shown while no card is selected. */
import { ChoiceControl } from "@f1/sdk/vue";
import type { Screen } from "../types/grid.ts";
import type { Layout } from "../types/layout.ts";
import { changeScreen } from "./edit-layout.ts";

const { layout } = defineProps<{ layout: Layout }>();
const emit = defineEmits<{ change: [layout: Layout] }>();
const screens = [
  { value: "phone", name: "A phone" },
  { value: "tablet", name: "A tablet" },
  { value: "computer", name: "A computer" },
];
</script>

<template>
  <div class="details">
    <label>Made for <ChoiceControl label="Made for" :choices="screens" :model-value="layout.screen" @update:model-value="(screen) => emit('change', changeScreen(layout, screen as Screen))" /></label>
    <p>On a smaller screen, the cards are placed again by themselves.</p>
    <p>Choose something in the list at the left to add it. Drag a card to move it, and its corner to change its size. Select it to change what it shows.</p>
  </div>
</template>

<style scoped>
.details {
  display: grid;
  gap: 0.75rem;
}

label {
  display: grid;
  gap: 0.25rem;
}

p {
  color: var(--f1-quiet);
  font-size: 0.85rem;
  margin: 0;
}
</style>

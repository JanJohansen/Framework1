<script setup lang="ts">
/** What can be changed about a heading. */
import { longestName, type HeadingCard } from "../types/layout.ts";
import type { CardChange } from "./edit-layout.ts";

defineProps<{ card: HeadingCard }>();
const emit = defineEmits<{ change: [change: CardChange]; remove: [] }>();
</script>

<template>
  <div class="details">
    <label>Text <input type="text" :maxlength="longestName" :value="card.text" @input="(event) => emit('change', { text: (event.target as HTMLInputElement).value })" /></label>
    <button type="button" class="danger" @click="emit('remove')">Remove the heading</button>
  </div>
</template>

<style scoped>
.details {
  display: grid;
  gap: calc(var(--f1-step) * 3.5);
}

label {
  display: grid;
  gap: var(--f1-step);
}

.danger {
  justify-self: start;
}
</style>

<script setup lang="ts">
/** Shows and hides a panel. The drawing shows on which side it is, and whether it is open. */
import { computed } from "vue";
import type { Side } from "./panels.ts";

const { side } = defineProps<{ side: Side }>();
const isOpen = defineModel<boolean>({ required: true });
const label = computed(() => `${isOpen.value ? "Hide" : "Show"} the ${side} panel`);
</script>

<template>
  <button type="button" class="quiet panel-button" :aria-label="label" :title="label" @click="isOpen = !isOpen">
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
      <rect :x="side === 'left' ? 1.5 : 10" y="2.5" width="4.5" height="11" :fill="isOpen ? 'currentColor' : 'none'" />
    </svg>
  </button>
</template>

<style scoped>
.panel-button {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex: none;
  justify-content: center;
  min-width: max(2rem, var(--f1-control));
  padding: 0;
}

.panel-button:hover {
  color: var(--f1-text);
}
</style>

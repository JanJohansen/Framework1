<script setup lang="ts">
/** The small clock at the end of a row, which opens the history of the output. */
defineProps<{ label: string }>();
</script>

<template>
  <button type="button" class="quiet clock" :aria-label="`History of ${label}`" title="History">
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" /><path d="M8 4.4V8l2.5 1.6" /></svg>
  </button>
</template>

<style scoped>
.clock {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  justify-content: center;
  margin-right: -0.5rem;
  min-width: var(--f1-control);
  padding: 0;
}

.clock:hover {
  color: var(--f1-text);
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 1.4;
}
</style>

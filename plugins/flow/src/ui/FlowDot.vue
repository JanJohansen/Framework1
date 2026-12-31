<script setup lang="ts">
/** The dot that says how a flow is: green when it runs, red when it has stopped, and empty when it does nothing on purpose. */
import type { ListedFlow } from "./use-flows.ts";

defineProps<{ status: ListedFlow["status"] }>();
</script>

<template>
  <span class="dot" :class="status.toLowerCase().replace(' ', '-')" role="img" :aria-label="status"></span>
</template>

<style scoped>
.dot {
  border: 1.5px solid var(--f1-quiet);
  border-radius: 50%;
  box-sizing: border-box;
  flex: none;
  height: 0.55rem;
  margin: 0 calc(var(--f1-step) * 0.5);
  width: 0.55rem;
}

.runs {
  background: var(--f1-good);
  border-color: var(--f1-good);
}

.stopped {
  background: var(--f1-bad);
  border-color: var(--f1-bad);
}
</style>

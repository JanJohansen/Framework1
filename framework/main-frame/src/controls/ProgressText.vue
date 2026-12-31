<script setup lang="ts">
/** What the page provides for `ProgressText` of the SDK. */
import { computed, onBeforeUnmount, ref } from "vue";

const { text, done, all } = defineProps<{ text: string; done?: number; all?: number }>();
const isMeasured = computed(() => done !== undefined && all !== undefined && all > 0);

/** How long it has taken is only of interest when one begins to wonder. In seconds. */
const shownAfter = 3;
const startedAt = performance.now();
const seconds = ref(0);
const timer = setInterval(() => (seconds.value = Math.floor((performance.now() - startedAt) / 1000)), 1000);
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <span class="progress-text" data-frame role="status">
    <progress v-if="isMeasured" :value="done" :max="all" :aria-label="text" />
    <span v-else class="spinner" aria-hidden="true" />
    <span>{{ text }} …</span>
    <!-- Not read aloud each second. -->
    <span v-if="seconds >= shownAfter" class="seconds" aria-hidden="true">{{ seconds }} s</span>
  </span>
</template>

<style scoped>
.progress-text {
  align-items: center;
  color: var(--f1-quiet);
  display: inline-flex;
  gap: calc(var(--f1-step) * 2);
}

.spinner {
  animation: turn 0.9s linear infinite;
  border: 2px solid color-mix(in oklab, var(--f1-accent) 25%, transparent);
  border-radius: 50%;
  border-top-color: var(--f1-accent);
  flex: none;
  height: 1em;
  width: 1em;
}

progress {
  accent-color: var(--f1-accent);
  width: 6rem;
}

.seconds {
  font-variant-numeric: tabular-nums;
}

@keyframes turn {
  to {
    transform: rotate(1turn);
  }
}

/* It must still be seen that something happens. */
@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation: fade 1.2s ease-in-out infinite alternate;
  }

  @keyframes fade {
    to {
      opacity: 0.3;
    }
  }
}
</style>

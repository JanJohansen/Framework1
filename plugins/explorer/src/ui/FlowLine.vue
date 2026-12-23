<script setup lang="ts">
// PROTOTYPE. A line in the direction of the data. The dots move faster, and the line is thicker, the more there is.
import { computed } from "vue";
const { rate, colour = "var(--f1-accent)" } = defineProps<{ d: string; rate: number; colour?: string; isBroken?: boolean }>();
const level = computed(() => (rate <= 0 ? 0 : rate < 2 ? 1 : rate < 10 ? 2 : rate < 25 ? 3 : 4));
</script>

<template>
  <g fill="none">
    <path :d="d" :stroke="isBroken ? 'var(--f1-bad)' : 'var(--f1-border)'" :stroke-width="1 + level * 0.8" :stroke-dasharray="isBroken ? '4 6' : undefined" />
    <path v-if="level" :key="level" :d="d" class="moving" :stroke="colour" :stroke-width="2.5 + level * 0.7" stroke-linecap="round" :style="{ animationDuration: `${[0, 2.6, 1.4, 0.8, 0.45][level]}s` }" />
  </g>
</template>

<style scoped>
.moving { animation: move linear infinite; stroke-dasharray: 0.1 21.9; }
@keyframes move { from { stroke-dashoffset: 22; } to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) { .moving { animation: none; } }
</style>

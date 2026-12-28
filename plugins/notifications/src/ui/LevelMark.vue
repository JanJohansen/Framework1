<script setup lang="ts">
/** The icon of a level in its colour. */
import { computed } from "vue";
import { levelOf } from "@f1/sdk";

const { level } = defineProps<{ level: string }>();
const described = computed(() => levelOf(level));
</script>

<template>
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" :aria-label="described.name" :style="{ color: `var(${described.colour})` }"><path :d="described.icon" /></svg>
</template>

<style scoped>
svg {
  flex: none;
}
</style>

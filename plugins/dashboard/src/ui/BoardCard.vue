<script setup lang="ts">
/** What one card shows: an object, a value or a heading. Around it is the grid, which gives it its place. */
import type { Card } from "../types/layout.ts";
import ObjectCard from "./ObjectCard.vue";
import ValueCard from "./ValueCard.vue";

defineProps<{ card: Card }>();
</script>

<template>
  <h2 v-if="card.kind === 'heading'">{{ card.text }}</h2>
  <ValueCard v-else-if="card.kind === 'value'" :key="`${card.object}:${card.output}`" :card="card" />
  <ObjectCard v-else :key="card.object" :card="card" />
</template>

<style scoped>
/* At the bottom, so that it is close to what it is about. */
h2 {
  align-content: end;
  box-sizing: border-box;
  font-size: 1.1rem;
  height: 100%;
  margin: 0;
  overflow: hidden;
  padding: 0 0.25rem 0.1rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

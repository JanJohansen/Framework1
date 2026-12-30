<script setup lang="ts">
/** What one card shows: an object, a value, a heading, a page link or a group. Around it is the grid, which gives it its place. */
import type { Card } from "../types/layout.ts";
import GroupCard from "./GroupCard.vue";
import PageLinkCard from "./PageLinkCard.vue";
import ObjectCard from "./ObjectCard.vue";
import ValueCard from "./ValueCard.vue";

defineProps<{ card: Card; /** How many columns of the grid it has. */ columns: number; /** The cards are below each other, on a narrow screen. */ isStacked: boolean }>();
</script>

<template>
  <h2 v-if="card.type === 'heading'">{{ card.text }}</h2>
  <ValueCard v-else-if="card.type === 'value'" :key="`${card.object}:${card.output}`" :card="card" />
  <PageLinkCard v-else-if="card.type === 'page-link'" :card="card" />
  <GroupCard v-else-if="card.type === 'group'" :card="card" :columns="columns" :is-stacked="isStacked" />
  <ObjectCard v-else :key="card.object" :card="card" />
</template>

<style scoped>
/* At the bottom, so that it is close to what it is about. */
h2 {
  align-content: end;
  box-sizing: border-box;
  font-size: var(--f1-text-large);
  height: 100%;
  margin: 0;
  overflow: hidden;
  padding: 0 var(--f1-step) calc(var(--f1-step) * 0.5);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

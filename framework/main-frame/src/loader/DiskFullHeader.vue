<script setup lang="ts">
/** A red header above everything while the disk of F1 is full, so that every user sees that changes are not saved. It cannot be closed, and goes away by itself. */
import { computed } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { appOfPage } from "./app-of-page.ts";

const disk = useF1().subscribe("f1/disk") as Subscription<LiveObject | undefined>;
const isFull = computed(() => disk.data?.outputs?.isFull?.value === true);
const folder = computed(() => disk.data?.outputs?.folder?.value);
</script>

<template>
  <div v-if="isFull" class="disk-full" role="alert">
    <strong>The disk is full</strong>
    <span>Changes cannot be saved. {{ appOfPage.title }} keeps running. An administrator must free up space on the disk with {{ folder }}.</span>
  </div>
</template>

<style scoped>
.disk-full {
  background: var(--f1-alarm);
  color: var(--f1-on-alarm);
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 0 calc(var(--f1-step) * 3);
  overflow-wrap: anywhere;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
}
</style>

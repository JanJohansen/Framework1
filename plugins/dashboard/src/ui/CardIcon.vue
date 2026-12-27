<script setup lang="ts">
/** One of the icons that can be chosen for a page link, as large as the text around it says. What it is beside says what it means. */
import { icons, type IconName } from "../types/icons.ts";

defineProps<{ name: IconName }>();
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="icons[name].path" /></svg>
</template>

<style scoped>
svg {
  flex: none;
  height: 1.5em;
  width: 1.5em;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}
</style>

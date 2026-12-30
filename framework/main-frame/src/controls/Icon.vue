<script setup lang="ts">
/** What the page provides for `Icon` of the SDK. */
import type { IconName } from "@f1/sdk/vue";
import { iconPaths } from "./icons.ts";

defineProps<{ name?: IconName; path?: string }>();
</script>

<template>
  <svg class="icon" data-frame viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="path ?? (name && iconPaths[name])" /></svg>
</template>

<style scoped>
.icon {
  display: block;
  flex: none;
  height: 1.3em;
  width: 1.3em;
}
</style>

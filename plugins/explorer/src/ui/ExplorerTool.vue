<script setup lang="ts">
/**
 * An icon in the top bar that opens a small window to find any object, whichever view is open. The window's content exists only
 * while it is open, so the objects are followed only then.
 */
import { ToolTemplate, useCanOpenView } from "@f1/sdk/vue";
import ObjectSearch from "./ObjectSearch.vue";

const canOpenExplorer = useCanOpenView("explorer");
</script>

<template>
  <ToolTemplate v-if="canOpenExplorer" title="Search objects">
    <template #icon>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="10.500" cy="10.500" r="6.500" /><path d="M15.500 15.500 20 20" /></svg>
    </template>
    <template #default="{ close }">
      <ObjectSearch :close="close" />
    </template>
  </ToolTemplate>
</template>

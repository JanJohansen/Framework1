<script setup lang="ts">
/** The entry of the plugin in the navigation. */
import { NavigationTemplate } from "@f1/sdk/vue";
</script>

<template>
  <NavigationTemplate title="History">
    <template #icon>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 4v16h16M7.500 15l3.500-5 3.500 3 5-7" />
      </svg>
    </template>
  </NavigationTemplate>
</template>

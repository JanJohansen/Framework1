<script setup lang="ts">
/** The entry of the plugin in the navigation. The bell in the footer says how many there are. */
import { NavigationTemplate } from "@f1/sdk/vue";
</script>

<template>
  <NavigationTemplate title="Notifications">
    <template #icon>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15L6 16.500M10 20.500a2.200 2.200 0 0 0 4 0" />
      </svg>
    </template>
  </NavigationTemplate>
</template>

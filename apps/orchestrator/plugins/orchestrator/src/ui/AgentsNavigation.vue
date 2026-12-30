<script setup lang="ts">
/** The entry of the plugin in the navigation. */
import { NavigationTemplate } from "@f1/sdk/vue";
</script>

<template>
  <NavigationTemplate title="Agents">
    <template #icon>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="6.500" cy="12" r="3" />
        <circle cx="17.500" cy="6" r="2.500" />
        <circle cx="17.500" cy="18" r="2.500" />
        <path d="M9.200 10.600 15.200 7.200M9.200 13.400 15.200 16.800" />
      </svg>
    </template>
  </NavigationTemplate>
</template>

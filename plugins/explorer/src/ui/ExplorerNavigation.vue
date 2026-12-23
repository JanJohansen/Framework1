<script setup lang="ts">
/** The entry of the Explorer in the navigation, at the bottom next to the admin plugin. */
import { NavigationTemplate } from "@f1/sdk/vue";
</script>

<template>
  <NavigationTemplate title="Explorer">
    <template #icon>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="10.500" cy="10.500" r="6.500" />
        <path d="M15.500 15.500 20.500 20.500" />
      </svg>
    </template>
  </NavigationTemplate>
</template>

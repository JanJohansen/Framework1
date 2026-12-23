<script setup lang="ts">
import { NavigationTemplate } from "@f1/sdk/vue";
import { useAdministration } from "./use-administration.ts";

const { waiting, isLoaded } = useAdministration();
</script>

<template>
  <NavigationTemplate title="Admin">
    <template #icon>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3l7 3v5.500c0 4.300-2.900 7.800-7 9.500-4.100-1.700-7-5.200-7-9.500V6zM9 12l2.200 2.200L15.300 10" />
      </svg>
    </template>
    <template v-if="isLoaded && waiting.length > 0" #badge>
      <span :title="`${waiting.length} waiting for approval`">{{ waiting.length }}</span>
    </template>
  </NavigationTemplate>
</template>

<script setup lang="ts">
/** The entry of the flows in the navigation, with the number of those that have stopped. */
import { computed } from "vue";
import { NavigationTemplate, useF1 } from "@f1/sdk/vue";
import { useFlows } from "./use-flows.ts";

const { byId } = useFlows(useF1());
const stopped = computed(() => [...byId.value.values()].filter(({ status }) => status === "Stopped").length);
</script>

<template>
  <NavigationTemplate title="Flows">
    <template #icon>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 5h6v5H3zM15 14h6v5h-6zM9 7.500h2a3 3 0 0 1 3 3v3a3 3 0 0 0 1 3" />
      </svg>
    </template>
    <template v-if="stopped > 0" #badge>
      <span :title="`${stopped} stopped`">{{ stopped }}</span>
    </template>
  </NavigationTemplate>
</template>

<script setup lang="ts">
/** The entry of the flows in the navigation, with a sign when some have stopped. */
import { computed } from "vue";
import { Icon, SeveritySign, NavigationTemplate, useF1 } from "@f1/sdk/vue";
import { useFlows } from "./use-flows.ts";

const { byId } = useFlows(useF1());
const stopped = computed(() => [...byId.value.values()].filter(({ status }) => status === "Stopped").length);
</script>

<template>
  <NavigationTemplate title="Flows">
    <template #icon>
      <Icon name="flow" />
    </template>
    <template v-if="stopped > 0" #badge>
      <SeveritySign severity="alarm" :label="`${stopped} ${stopped === 1 ? 'flow has' : 'flows have'} stopped`" />
    </template>
  </NavigationTemplate>
</template>

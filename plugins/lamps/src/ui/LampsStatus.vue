<script setup lang="ts">
/** Says in the footer how many lamps are on, whichever view is open. */
import { computed } from "vue";
import { StatusTemplate } from "@f1/sdk/vue";
import { isOn } from "./lamp.ts";
import { useLamps } from "./use-lamps.ts";

const { all, isLoaded } = useLamps();
const count = computed(() => all.value.filter(isOn).length);
</script>

<template>
  <StatusTemplate>
    <template v-if="isLoaded && all.length > 0">{{ count || "No" }} {{ count === 1 ? "lamp" : "lamps" }} on</template>
  </StatusTemplate>
</template>

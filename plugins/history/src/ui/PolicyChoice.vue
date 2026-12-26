<script setup lang="ts">
/** The list that a policy is chosen in. An empty choice means that nothing is chosen here, and `otherwise` says what applies then. Somebody who cannot choose reads it. */
import { notRecorded } from "@f1/sdk";
import type { Policies } from "./use-home.ts";

const { chosen, policies } = defineProps<{ label: string; chosen: string | undefined; otherwise: string; policies: Policies; canChange: boolean; isBusy: boolean }>();
const emit = defineEmits<{ choose: [policy: string | null] }>();

function choose(event: Event) {
  const list = event.target as HTMLSelectElement;
  emit("choose", list.value || null);
  // It shows what F1 has, which is only changed when F1 has accepted it.
  list.value = chosen ?? "";
}
</script>

<template>
  <select v-if="canChange" :aria-label="label" :value="chosen ?? ''" :disabled="isBusy" @change="choose">
    <option value="">{{ otherwise }}</option>
    <option v-for="{ name, title } in policies.all.value" :key="name" :value="name">{{ title }}</option>
    <option :value="notRecorded">Not recorded</option>
  </select>
  <span v-else>{{ chosen === undefined ? otherwise : policies.titleOf(chosen) }}</span>
</template>

<style scoped>
select {
  max-width: 100%;
}
</style>

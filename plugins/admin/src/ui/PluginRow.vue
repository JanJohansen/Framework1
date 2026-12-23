<script setup lang="ts">
/** An installed plugin in the table, with what is wrong with it. */
import AskingSwitch from "./AskingSwitch.vue";
import type { ShownPlugin } from "./clients.ts";
import { useCalls } from "./use-calls.ts";

const { plugin, canChange } = defineProps<{ plugin: ShownPlugin; canChange: boolean }>();
const { call, problem } = useCalls(() => plugin.id);
</script>

<template>
  <tr :class="{ disabled: plugin.isDisabled }">
    <td>
      <span class="name">{{ plugin.title }}</span>
      <p v-for="text in plugin.problems" :key="text">{{ text }}</p>
      <p v-if="problem" role="alert">{{ problem }}</p>
    </td>
    <td :title="plugin.canBeDisabled ? undefined : 'It is needed, and cannot be disabled'">
      <AskingSwitch :is-on="plugin.isDisabled" :label="`${plugin.title} is disabled`" :disabled="!canChange || !plugin.canBeDisabled" @ask="(value) => call('setDisabled', { value })" />
    </td>
  </tr>
</template>

<style scoped>
td:first-child {
  overflow-wrap: anywhere;
}

.disabled .name {
  color: var(--f1-quiet);
  text-decoration: line-through;
}

p {
  color: var(--f1-bad);
  margin: 0;
}
</style>

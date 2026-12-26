<script setup lang="ts">
/** An installed plugin in the table, with what is wrong with it. */
import { ref } from "vue";
import AskingSwitch from "./AskingSwitch.vue";
import type { ShownPlugin } from "./clients.ts";
import PluginConfiguration from "./PluginConfiguration.vue";
import { useCalls } from "./use-calls.ts";

const { plugin, canChange } = defineProps<{ plugin: ShownPlugin; canChange: boolean }>();
const { call, problem } = useCalls(() => plugin.id);
const isConfiguring = ref(false);
</script>

<template>
  <tr :class="{ disabled: plugin.isDisabled }">
    <td>
      <div class="what">
        <span class="name">{{ plugin.title }}</span>
        <button v-if="plugin.configured.length > 0" type="button" :aria-label="`Configuration of ${plugin.title}`" @click="isConfiguring = true">Configuration</button>
      </div>
      <PluginConfiguration v-if="isConfiguring" :plugin="plugin" @close="isConfiguring = false" />
      <p v-for="text in plugin.problems" :key="text">{{ text }}</p>
      <p v-if="problem" role="alert">{{ problem }}</p>
    </td>
    <td :title="plugin.canBeDisabled ? undefined : 'It is needed, and cannot be disabled'">
      <AskingSwitch :is-on="!plugin.isDisabled" :label="`${plugin.title} is enabled`" :disabled="!canChange || !plugin.canBeDisabled" @ask="(value) => call('setDisabled', { value: !value })" />
    </td>
  </tr>
</template>

<style scoped>
td:first-child {
  overflow-wrap: anywhere;
}

.what {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  justify-content: space-between;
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

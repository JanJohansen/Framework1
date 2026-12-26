<script setup lang="ts">
/** An installed plugin in the table, with what is wrong with it. */
import { computed, ref } from "vue";
import AskingSwitch from "./AskingSwitch.vue";
import type { ShownPlugin } from "./clients.ts";
import PluginConfiguration from "./PluginConfiguration.vue";
import { useCalls } from "./use-calls.ts";

const { plugin, canChange } = defineProps<{ plugin: ShownPlugin; canChange: boolean }>();
const { call, problem } = useCalls(() => plugin.id);
const isConfiguring = ref(false);
const healthText = computed(() => `${plugin.title}: ${{ well: "no problems", problem: "has a problem", disabled: "is disabled" }[plugin.health]}`);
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
    <td>
      <span class="health" :class="plugin.health" role="img" :aria-label="healthText" :title="healthText">
        <svg v-if="plugin.health === 'problem'" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="9" /><path d="M10 5v6M10 14.500v.01" /></svg>
        <template v-else-if="plugin.health === 'disabled'">–</template>
      </span>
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

.health {
  color: var(--f1-quiet);
  display: inline-grid;
  height: 1.25rem;
  place-items: center;
  vertical-align: middle;
  width: 1.25rem;
}

.health.well::before {
  background: var(--f1-good);
  border-radius: 50%;
  content: "";
  height: 0.7rem;
  width: 0.7rem;
}

.health svg {
  fill: var(--f1-bad);
  stroke: var(--f1-surface);
  stroke-linecap: round;
  stroke-width: 2.4;
}

.health circle {
  stroke: none;
}

p {
  color: var(--f1-bad);
  margin: 0;
}
</style>

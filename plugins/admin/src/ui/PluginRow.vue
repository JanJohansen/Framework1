<script setup lang="ts">
/** A plugin that is used, in the table, with what is wrong with it. */
import { computed, ref } from "vue";
import { SwitchControl } from "@f1/sdk/vue";
import AddInstance from "./AddInstance.vue";
import type { ShownPlugin } from "./clients.ts";
import IconButton from "./IconButton.vue";
import PluginConfiguration from "./PluginConfiguration.vue";
import PluginIcon from "./PluginIcon.vue";
import RemovePlugin from "./RemovePlugin.vue";
import { useCalls } from "./use-calls.ts";

const { plugin, canChange } = defineProps<{ plugin: ShownPlugin; canChange: boolean }>();
const { call, problem } = useCalls(() => plugin.id);
const isConfiguring = ref(false);
const isRemoving = ref(false);
const isAdding = ref(false);
const about = computed(() => [plugin.instanceOf && `Another ${plugin.instanceOf}, ${plugin.name}`, plugin.description].filter(Boolean));
const healthText = computed(() => `${plugin.title}: ${{ well: "no problems", problem: "has a problem", disabled: "is disabled", missing: "is missing" }[plugin.health]}`);
</script>

<template>
  <tr :class="{ disabled: plugin.isDisabled }">
    <td>
      <div class="what">
        <div class="about">
          <PluginIcon :icon="plugin.icon" />
          <div>
            <span class="name">{{ plugin.title }}</span> <small v-if="plugin.version">{{ plugin.version }}</small>
            <small v-for="text in about" :key="text" class="line">{{ text }}</small>
          </div>
        </div>
        <div class="buttons">
          <IconButton v-if="plugin.configured.length > 0" icon="configure" title="Configuration" :label="`Configuration of ${plugin.title}`" @click="isConfiguring = true" />
          <IconButton v-if="plugin.canHaveMore" icon="add" title="Add another" :disabled="!canChange" :label="`Add another ${plugin.title}`" @click="isAdding = true" />
          <IconButton v-if="plugin.canBeRemoved" icon="remove" title="Remove" :disabled="!canChange" :label="`Remove ${plugin.title}`" @click="isRemoving = true" />
        </div>
      </div>
      <PluginConfiguration v-if="isConfiguring" :plugin="plugin" @close="isConfiguring = false" />
      <AddInstance v-if="isAdding" :plugin="plugin" @close="isAdding = false" />
      <RemovePlugin v-if="isRemoving" :plugin="plugin" @close="isRemoving = false" />
      <p v-for="text in plugin.problems" :key="text">{{ text }}</p>
      <p v-if="problem" role="alert">{{ problem }}</p>
    </td>
    <td :title="plugin.canBeDisabled ? undefined : 'It is needed, and cannot be disabled'">
      <SwitchControl :model-value="!plugin.isDisabled" :label="`${plugin.title} is enabled`" :disabled="!canChange || !plugin.canBeDisabled" @update:model-value="(value) => call('setDisabled', { value: !value })" />
    </td>
    <td>
      <span class="health" :class="plugin.health" role="img" :aria-label="healthText" :title="healthText">
        <svg v-if="plugin.health === 'problem' || plugin.health === 'missing'" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="9" /><path d="M10 5v6M10 14.500v.01" /></svg>
        <template v-else-if="plugin.health === 'disabled'">–</template>
      </span>
    </td>
  </tr>
</template>

<style scoped>
/* The heading of the column says what is on. */
td {
  --f1-switch-text: none;
}

td:first-child {
  overflow-wrap: anywhere;
}

.what {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.75rem;
}

.about {
  align-items: center;
  display: flex;
  flex: 1 1 9rem;
  gap: 0.75rem;
  min-width: 0;
}

small {
  color: var(--f1-quiet);
}

.line {
  display: block;
}

.buttons {
  display: flex;
  margin-left: auto;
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

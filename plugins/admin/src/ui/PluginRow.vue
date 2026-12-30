<script setup lang="ts">
/** A plugin that is used, in the table, with what is wrong with it. */
import { computed, ref } from "vue";
import { Icon, IconButton, SwitchControl } from "@f1/sdk/vue";
import AddInstance from "./AddInstance.vue";
import type { ShownPlugin } from "./clients.ts";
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
const isFailing = computed(() => plugin.health === "problem" || plugin.health === "missing");
const healthText = computed(() => `${plugin.title}: ${{ well: "no problems", problem: "has a problem", disabled: "is disabled", missing: "is missing" }[plugin.health]}`);
</script>

<template>
  <tr :class="{ disabled: plugin.isDisabled, failing: isFailing }">
    <td>
      <div class="what">
        <span class="health" role="img" :aria-label="healthText" :title="healthText"><Icon v-if="isFailing" name="warning" /><PluginIcon v-else :icon="plugin.icon" /></span>
        <div class="about">
          <span class="name">{{ plugin.title }}</span> <small v-if="plugin.version">{{ plugin.version }}</small>
          <p v-for="text in plugin.problems" :key="text">{{ text }}</p>
          <small v-for="text in about" :key="text" class="line">{{ text }}</small>
        </div>
      </div>
      <PluginConfiguration v-if="isConfiguring" :plugin="plugin" @close="isConfiguring = false" />
      <AddInstance v-if="isAdding" :plugin="plugin" @close="isAdding = false" />
      <RemovePlugin v-if="isRemoving" :plugin="plugin" @close="isRemoving = false" />
      <p v-if="problem" role="alert">{{ problem }}</p>
    </td>
    <td :title="plugin.canBeDisabled ? undefined : 'It is needed, and cannot be disabled'">
      <SwitchControl :model-value="!plugin.isDisabled" :label="`${plugin.title} is enabled`" :disabled="!canChange || !plugin.canBeDisabled" @update:model-value="(value) => call('setDisabled', { value: !value })" />
    </td>
    <td>
      <div class="buttons">
        <IconButton v-if="plugin.configured.length > 0" icon="configure" title="Configuration" :label="`Configuration of ${plugin.title}`" @click="isConfiguring = true" />
        <IconButton v-if="plugin.canHaveMore" icon="add" title="Add another" :disabled="!canChange" :label="`Add another ${plugin.title}`" @click="isAdding = true" />
        <IconButton v-if="plugin.canBeRemoved" icon="remove" title="Remove" is-danger :disabled="!canChange" :label="`Remove ${plugin.title}`" @click="isRemoving = true" />
      </div>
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

/* It is seen before anything else in the list. */
.failing td {
  background: color-mix(in oklab, var(--f1-bad) 17%, var(--f1-card));
}

.failing td:first-child {
  box-shadow: inset 4px 0 var(--f1-bad);
}

.what {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 3);
}

.about {
  flex: 1;
  min-width: 0;
}

.health {
  display: grid;
  flex: none;
  place-items: center;
  width: 2rem;
}

.failing .health {
  color: var(--f1-bad);
  font-size: var(--f1-text-title);
}

.name {
  font-weight: 600;
}

small {
  color: var(--f1-quiet);
}

.failing small {
  color: var(--f1-text);
}

.line {
  display: block;
}

.buttons {
  display: flex;
  justify-content: flex-end;
}

.disabled .name {
  color: var(--f1-quiet);
  text-decoration: line-through;
}

p {
  color: var(--f1-bad);
  font-weight: 600;
  margin: 0;
}

@media (max-width: 700px) {
  .buttons {
    align-items: flex-end;
    flex-direction: column;
  }
}
</style>

<script setup lang="ts">
/** What an agent does without asking, its models, and where it works. */
import { computed, ref, watch } from "vue";
import { tellEditing, useF1 } from "@f1/sdk/vue";
import { modes, type Mode } from "@orchestrator/sdk";
import ModelsField from "./ModelsField.vue";
import { useAction } from "./use-action.ts";
import type { ShownAgent } from "./use-agents.ts";

const { agent } = defineProps<{ agent: ShownAgent }>();
const f1 = useF1();
const { problem, run } = useAction();
const call = (name: string, given: Record<string, unknown> = {}) => run(() => f1.call(`${agent.id}:calls.${name}`, given));
const harness = computed(() => agent.agent?.split("/")[0]);
const commands = ref("");
watch(() => agent.allowedCommands.join("\n"), (saved) => (commands.value = saved), { immediate: true });
tellEditing(() => commands.value !== agent.allowedCommands.join("\n"));
const isRemoving = ref(false);
</script>

<template>
  <details class="settings">
    <summary>{{ agent.mode }}, {{ agent.allowedCommands.length === 1 ? "1 command" : `${agent.allowedCommands.length} commands` }} without asking</summary>
    <div class="fields">
      <label>Permission mode
        <select :value="agent.mode" @change="call('setMode', { mode: ($event.target as HTMLSelectElement).value as Mode })"><option v-for="{ value } in modes" :key="value">{{ value }}</option></select>
        <small>{{ modes.find(({ value }) => value === agent.mode)?.description }}</small>
      </label>
      <label>Commands that it runs without asking, one on each line
        <textarea v-model="commands" rows="3" spellcheck="false" />
      </label>
      <button v-if="commands !== agent.allowedCommands.join('\n')" type="button" class="save" @click="call('setAllowedCommands', { commands: commands.split('\n') })">Save the commands</button>
      <ModelsField :models="agent.models" :harness="harness" @change="(models) => call('setModels', { models })" />
      <p>It works in <code>{{ agent.folder }}</code></p>
      <div class="buttons">
        <button type="button" title="Starts its harness again. Its session is over" @click="call('restart')">Start again</button>
        <button v-if="!isRemoving" type="button" class="danger" @click="isRemoving = true">Remove</button>
        <template v-else>
          <span>What it has done stays in the log.</span>
          <button type="button" class="danger" @click="call('remove')">Remove {{ agent.name }}</button>
          <button type="button" class="quiet" @click="isRemoving = false">Cancel</button>
        </template>
      </div>
      <p v-if="problem" role="alert">{{ problem }}</p>
    </div>
  </details>
</template>

<style scoped>
.settings { font-size: var(--f1-text-normal); padding: var(--f1-step) calc(var(--f1-step) * 3.5) 0; }
summary { color: var(--f1-quiet); cursor: pointer; min-height: 1.6rem; }
.fields { display: grid; gap: calc(var(--f1-step) * 2.5); max-height: 45vh; overflow: auto; padding: var(--f1-step) 0; }
label { display: grid; gap: var(--f1-step); }
small { color: var(--f1-quiet); }
textarea { font-family: var(--f1-code-font); font-size: var(--f1-text-small); width: 100%; }
p { margin: 0; overflow-wrap: anywhere; }
.save { justify-self: start; }
.buttons { align-items: center; display: flex; flex-wrap: wrap; gap: calc(var(--f1-step) * 1.5); }
[role="alert"] { color: var(--f1-bad); }
</style>

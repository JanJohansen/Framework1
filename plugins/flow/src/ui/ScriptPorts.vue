<script setup lang="ts">
/**
 * The ports of one type that a user gives a script, such as its inputs. A name counts when the user is done with it, since the links and the code follow
 * it. One that cannot be used is refused in the field, so that two ports are never mixed up in the code.
 */
import { ref } from "vue";
import type { Choice } from "@f1/sdk";
import { ChoiceControl } from "@f1/sdk/vue";
import { problemWithPortName, type ScriptPort } from "../types/block-types.ts";

const { label, types, modelValue, taken } = defineProps<{ id: string; label: string; types: readonly Choice[]; modelValue: readonly ScriptPort[]; disabled: boolean; /** Names of ports in other lists that the code finds in the same place. */ taken: readonly string[] }>();
const emit = defineEmits<{ "update:modelValue": [ports: readonly ScriptPort[]] }>();

const change = (place: number, changed: Partial<ScriptPort>) => emit("update:modelValue", modelValue.map((port, each) => (each === place ? { ...port, ...changed } : port)));
/** The last name that was refused. It stays in the field, so that it can be corrected. */
const refused = ref<{ place: number; name: string; problem: string }>();
function rename(place: number, name: string) {
  const others = [...taken, ...modelValue.filter((_, each) => each !== place).map((port) => port.name)];
  const problem = problemWithPortName(name, others);
  refused.value = problem === undefined ? undefined : { place, name, problem };
  if (problem === undefined && name !== modelValue[place]!.name) change(place, { name });
}
function remove(place: number) {
  refused.value = undefined;
  emit("update:modelValue", modelValue.filter((_, each) => each !== place));
}
function add() {
  // "Inputs" gives "input1", and so on.
  const word = label.toLowerCase().replace(/s$/, "");
  let number = 1;
  while ([...taken, ...modelValue.map(({ name }) => name)].includes(`${word}${number}`)) number++;
  emit("update:modelValue", [...modelValue, { name: `${word}${number}`, valueType: types[0]!.value }]);
}
</script>

<template>
  <div :id="id" class="ports" role="group" :aria-label="label">
    <div v-for="(port, place) in modelValue" :key="place" class="row">
      <input type="text" spellcheck="false" :aria-label="`Name of ${port.name}`" :disabled="disabled" :value="refused?.place === place ? refused.name : port.name" @change="(event) => rename(place, (event.target as HTMLInputElement).value.trim())" />
      <ChoiceControl :label="`Type of ${port.name}`" :choices="types" :model-value="port.valueType" :disabled="disabled" @update:model-value="(valueType) => change(place, { valueType })" />
      <button type="button" class="quiet" :disabled="disabled" :aria-label="`Remove ${port.name}`" :title="`Remove ${port.name}`" @click="remove(place)">✕</button>
      <small v-if="refused?.place === place" class="problem" role="alert">{{ refused.problem }}</small>
    </div>
    <button type="button" class="quiet add" :disabled="disabled" :aria-label="`Add to ${label}`" @click="add">+ Add</button>
  </div>
</template>

<style scoped>
.ports {
  display: grid;
  gap: var(--f1-step);
}

/* The list of types has a lowest width of its own. */
.row {
  display: grid;
  gap: var(--f1-step);
  grid-template-columns: minmax(0, 1fr) 9rem auto;
}

.row button {
  min-width: var(--f1-control);
  padding: 0;
}

.problem {
  color: var(--f1-bad);
  font-size: var(--f1-text-small);
  grid-column: 1 / -1;
}

.add {
  color: var(--f1-accent);
  justify-self: start;
}
</style>

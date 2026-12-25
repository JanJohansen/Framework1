<script setup lang="ts">
/** The ports of one kind that a user gives a script, such as its inputs. A name counts when the user is done with it, since a link follows it. */
import type { Choice } from "@f1/sdk";
import { ChoiceControl } from "@f1/sdk/vue";
import type { ScriptPort } from "../types/block-types.ts";

const { label, types, modelValue } = defineProps<{ id: string; label: string; types: readonly Choice[]; modelValue: readonly ScriptPort[]; disabled: boolean }>();
const emit = defineEmits<{ "update:modelValue": [ports: readonly ScriptPort[]] }>();

const change = (place: number, changed: Partial<ScriptPort>) => emit("update:modelValue", modelValue.map((port, each) => (each === place ? { ...port, ...changed } : port)));
function add() {
  // "Inputs" gives "input1", and so on.
  const word = label.toLowerCase().replace(/s$/, "");
  let number = 1;
  while (modelValue.some(({ name }) => name === `${word}${number}`)) number++;
  emit("update:modelValue", [...modelValue, { name: `${word}${number}`, valueType: types[0]!.value }]);
}
</script>

<template>
  <div :id="id" class="ports" role="group" :aria-label="label">
    <div v-for="(port, place) in modelValue" :key="place" class="row">
      <input type="text" spellcheck="false" :aria-label="`Name of ${port.name}`" :disabled="disabled" :value="port.name" @change="(event) => change(place, { name: (event.target as HTMLInputElement).value.trim() })" />
      <ChoiceControl :label="`Type of ${port.name}`" :choices="types" :model-value="port.valueType" :disabled="disabled" @update:model-value="(valueType) => change(place, { valueType })" />
      <button type="button" class="quiet" :disabled="disabled" :aria-label="`Remove ${port.name}`" :title="`Remove ${port.name}`" @click="emit('update:modelValue', modelValue.filter((_, each) => each !== place))">✕</button>
    </div>
    <button type="button" class="quiet add" :disabled="disabled" :aria-label="`Add to ${label}`" @click="add">+ Add</button>
  </div>
</template>

<style scoped>
.ports {
  display: grid;
  gap: 0.3rem;
}

/* The list of types has a lowest width of its own. */
.row {
  display: grid;
  gap: 0.3rem;
  grid-template-columns: minmax(0, 1fr) 9rem auto;
}

.add {
  color: var(--f1-accent);
  justify-self: start;
}
</style>

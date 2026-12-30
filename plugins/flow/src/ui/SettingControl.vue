<script setup lang="ts">
/** The control for one setting of a node: one of F1's own for a simple value, and else one for a wait, a time of day, several choices, or the ports of a script. */
import { computed, ref, watch } from "vue";
import { clockFrom, standardTypeOf, type AnyValueType, type Choice, type ConfigFieldDefinition } from "@f1/sdk";
import { ChoiceControl, ValueControl } from "@f1/sdk/vue";
import type { ScriptPort } from "../types/block-types.ts";
import ScriptPorts from "./ScriptPorts.vue";
import { durationUnits, splitDuration } from "./value-text.ts";

const { id, field, label, modelValue, disabled, taken = [] } = defineProps<{ id: string; field: ConfigFieldDefinition; label: string; modelValue: unknown; disabled: boolean; /** Names that the ports of a script cannot have, since others have them. */ taken?: readonly string[] }>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const valueType = computed(() => standardTypeOf(field.valueType as AnyValueType));
const items = computed(() => (valueType.value.type === "list@1" ? standardTypeOf(valueType.value.items as AnyValueType) : undefined));
const choices = computed(() => items.value?.choices as readonly Choice[] | undefined);
const portTypes = computed(() => (items.value?.fields as { valueType: { choices: readonly Choice[] } } | undefined)?.valueType.choices);
const typed = (event: Event) => (event.target as HTMLInputElement).value;

/** The field for a time in the browser itself has AM and PM when its language does, so it is written as a text. What is no time is taken back. */
function writeTime(event: Event) {
  const field = event.target as HTMLInputElement;
  const time = clockFrom(field.value);
  field.value = time ?? String(modelValue ?? "");
  if (time !== undefined && time !== modelValue) emit("update:modelValue", time);
}

// The unit is the user's own, and stays while the number is changed.
const unit = ref(1000);
const duration = computed(() => (valueType.value.type === "duration@1" ? Number(modelValue ?? 0) : undefined));
watch(duration, (now) => now !== undefined && now % unit.value !== 0 && (unit.value = splitDuration(now).unit));
if (duration.value !== undefined) unit.value = splitDuration(duration.value).unit;
const units = durationUnits.map(({ value, name }) => ({ value: String(value), name }));
function chooseUnit(chosen: string) {
  const count = duration.value! / unit.value;
  unit.value = Number(chosen);
  emit("update:modelValue", count * unit.value);
}

function choose(value: string, isChosen: boolean) {
  const chosen = new Set(modelValue as string[]);
  if (isChosen) chosen.add(value);
  else chosen.delete(value);
  // In the order of the choices, whatever was clicked first.
  emit("update:modelValue", choices.value!.map((choice) => choice.value).filter((each) => chosen.has(each)));
}
</script>

<template>
  <span v-if="duration !== undefined" class="duration">
    <input :id="id" type="number" min="0" step="any" :disabled="disabled" :aria-label="label" :value="duration / unit" @change="(event) => typed(event) !== '' && emit('update:modelValue', Math.round(Number(typed(event)) * unit))" />
    <ChoiceControl :label="`Unit of ${label}`" :choices="units" :model-value="String(unit)" :disabled="disabled" @update:model-value="chooseUnit" />
  </span>
  <input v-else-if="valueType.type === 'time@1'" :id="id" type="text" inputmode="numeric" autocomplete="off" placeholder="HH:MM" :disabled="disabled" :aria-label="label" :value="modelValue" @change="writeTime" />
  <span v-else-if="choices" :id="id" class="choices" role="group" :aria-label="label">
    <label v-for="choice in choices" :key="choice.value">
      <input type="checkbox" :disabled="disabled" :checked="(modelValue as string[]).includes(choice.value)" @change="(event) => choose(choice.value, (event.target as HTMLInputElement).checked)" />
      {{ choice.name }}
    </label>
  </span>
  <ScriptPorts v-else-if="portTypes" :taken="taken" :id="id" :label="label" :types="portTypes" :model-value="(modelValue as ScriptPort[])" :disabled="disabled" @update:model-value="(ports) => emit('update:modelValue', ports)" />
  <ValueControl v-else :id="id" :label="label" :value-type="(field.valueType as AnyValueType)" :model-value="modelValue" :disabled="disabled" @update:model-value="(value) => emit('update:modelValue', value)" />
</template>

<style scoped>
/* The list of units has a lowest width of its own. */
.duration {
  display: grid;
  gap: calc(var(--f1-step) * 1.5);
  grid-template-columns: minmax(0, 1fr) 9rem;
}

.choices {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
}

.choices label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
}
</style>

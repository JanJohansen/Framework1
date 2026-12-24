<script setup lang="ts">
/**
 * One control for a field, which fits its value type: a switch for yes or no, a slider for a number with a lowest and a highest value, a
 * box for any other number, a list of choices, or a text. A secret text is typed in and never shown. A switch, a slider, a number and a
 * choice emit their value when the user is done with them, and a text emits it as it is typed, so that an untouched control sends nothing.
 */
import { valueFromText, type ConfigRow } from "./configuration.ts";
import SwitchControl from "./SwitchControl.vue";
import SliderControl from "./SliderControl.vue";

/** The name that a screen reader reads for the control. Left out, the name of the field is used, which is not always a friendly one. */
const { row, id, modelValue, label } = defineProps<{ row: ConfigRow; id: string; modelValue: unknown; label?: string }>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

function targetOf(event: Event): HTMLInputElement | HTMLSelectElement {
  return event.target as HTMLInputElement | HTMLSelectElement;
}

/** The lowest and highest value of a number, when the type gives both. A slider needs them. */
function boundsOf(row: ConfigRow): { min: number; max: number } | undefined {
  return typeof row.min === "number" && typeof row.max === "number" ? { min: row.min, max: row.max } : undefined;
}
</script>

<template>
  <SwitchControl
    v-if="row.control === 'checkbox'"
    :id="id"
    :label="label ?? row.name"
    :model-value="modelValue === true"
    @update:model-value="(value) => emit('update:modelValue', value)"
  />
  <SliderControl
    v-else-if="row.control === 'number' && boundsOf(row)"
    :id="id"
    :label="label ?? row.name"
    :model-value="modelValue === undefined ? undefined : Number(modelValue)"
    :min="boundsOf(row)!.min"
    :max="boundsOf(row)!.max"
    :unit="row.unit"
    @update:model-value="(value) => emit('update:modelValue', value)"
  />
  <input v-else-if="row.control === 'number'" :id="id" :aria-label="label ?? row.name" type="number" :min="typeof row.min === 'number' ? row.min : undefined" :max="typeof row.max === 'number' ? row.max : undefined" :value="String(modelValue ?? '')" @change="emit('update:modelValue', valueFromText(row, targetOf($event as Event).value))" />
  <select v-else-if="row.control === 'choice'" :id="id" :value="row.choices.findIndex((choice) => choice === modelValue)" @change="emit('update:modelValue', row.choices[Number(targetOf($event as Event).value)])">
    <option value="-1" disabled>choose</option>
    <option v-for="(choice, index) in row.choices" :key="index" :value="index">{{ String(choice) }}</option>
  </select>
  <input v-else-if="row.secret" :id="id" type="password" autocomplete="new-password" :placeholder="row.isSet ? 'set, type to change' : 'not set'" @input="emit('update:modelValue', targetOf($event as Event).value)" />
  <input v-else :id="id" type="text" :value="String(modelValue ?? '')" @input="emit('update:modelValue', targetOf($event as Event).value)" />
</template>

<script setup lang="ts">
/**
 * One control for a field, which fits its value type: a box for yes or no, a number, a list of choices, or a text. A secret text is
 * typed in and never shown. The value is emitted only when the user changes it, so that an untouched control sends nothing.
 */
import { valueFromText, type ConfigRow } from "./configuration.ts";

const { row, id, modelValue } = defineProps<{ row: ConfigRow; id: string; modelValue: unknown }>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

function targetOf(event: Event): HTMLInputElement | HTMLSelectElement {
  return event.target as HTMLInputElement | HTMLSelectElement;
}
</script>

<template>
  <input v-if="row.control === 'checkbox'" :id="id" type="checkbox" :checked="modelValue === true" @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)" />
  <input
    v-else-if="row.control === 'number'"
    :id="id"
    type="number"
    :min="typeof row.min === 'number' ? row.min : undefined"
    :max="typeof row.max === 'number' ? row.max : undefined"
    :value="String(modelValue ?? '')"
    @input="emit('update:modelValue', valueFromText(row, targetOf($event as Event).value))"
  />
  <select v-else-if="row.control === 'choice'" :id="id" :value="row.choices.findIndex((choice) => choice === modelValue)" @change="emit('update:modelValue', row.choices[Number(targetOf($event as Event).value)])">
    <option value="-1" disabled>choose</option>
    <option v-for="(choice, index) in row.choices" :key="index" :value="index">{{ String(choice) }}</option>
  </select>
  <input v-else-if="row.secret" :id="id" type="password" autocomplete="new-password" :placeholder="row.isSet ? 'set, type to change' : 'not set'" @input="emit('update:modelValue', targetOf($event as Event).value)" />
  <input v-else :id="id" type="text" :value="String(modelValue ?? '')" @input="emit('update:modelValue', targetOf($event as Event).value)" />
</template>

<script setup lang="ts">
/**
 * One control for a field, which fits its value type: a switch for yes or no, a slider for a number with a lowest and a highest value, a
 * box for any other number, a list of choices, a colour, or a text. A secret text is typed in and never shown. A switch, a slider, a number, a
 * choice and a colour emit their value when the user is done with them, and a text emits it as it is typed, so that an untouched control sends nothing.
 */
import { valueFromText, type ConfigRow } from "./configuration.ts";
import ColorControl from "./ColorControl.vue";
import SwitchControl from "./SwitchControl.vue";
import SliderControl from "./SliderControl.vue";

/** `label` is the name that a screen reader reads for the control. Left out, that of the field is used. */
const { row, id, modelValue, label, disabled = false } = defineProps<{ row: ConfigRow; id: string; modelValue: unknown; label?: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

function targetOf(event: Event): HTMLInputElement | HTMLSelectElement {
  return event.target as HTMLInputElement | HTMLSelectElement;
}

/** With more steps than this, a slider is too coarse to hit the value that one wants, such as a number of seconds up to a whole day. */
const mostSliderSteps = 5000;

/** The lowest and highest value of a number that a slider fits. `undefined` when the type does not give both, or when there are too many between them. */
function boundsOf({ min, max, step = 1 }: ConfigRow): { min: number; max: number } | undefined {
  if (typeof min !== "number" || typeof max !== "number") return undefined;
  return (max - min) / step <= mostSliderSteps ? { min, max } : undefined;
}
</script>

<template>
  <SwitchControl
    v-if="row.control === 'checkbox'"
    :id="id"
    :label="label ?? row.label"
    :model-value="typeof modelValue === 'boolean' ? modelValue : undefined"
    :disabled="disabled"
    @update:model-value="(value) => emit('update:modelValue', value)"
  />
  <SliderControl
    v-else-if="row.control === 'number' && boundsOf(row)"
    :id="id"
    :label="label ?? row.label"
    :model-value="modelValue === undefined ? undefined : Number(modelValue)"
    :min="boundsOf(row)!.min"
    :max="boundsOf(row)!.max"
    :step="row.step"
    :unit="row.unit"
    :disabled="disabled"
    @update:model-value="(value) => emit('update:modelValue', value)"
  />
  <span v-else-if="row.control === 'number'" class="number">
    <input :id="id" :disabled="disabled" :step="row.step ?? 'any'" :aria-label="label ?? row.label" type="number" :min="typeof row.min === 'number' ? row.min : undefined" :max="typeof row.max === 'number' ? row.max : undefined" :value="String(modelValue ?? '')" @change="emit('update:modelValue', valueFromText(row, targetOf($event as Event).value))" />
    <small v-if="row.unit">{{ row.unit }}</small>
  </span>
  <ColorControl v-else-if="row.control === 'color'" :id="id" :label="label ?? row.label" :model-value="modelValue" :disabled="disabled" @update:model-value="(value) => emit('update:modelValue', value)" />
  <select v-else-if="row.control === 'choice'" :id="id" :disabled="disabled" :aria-label="label ?? row.label" :value="row.choices.findIndex((choice) => choice === modelValue)" @change="emit('update:modelValue', row.choices[Number(targetOf($event as Event).value)])">
    <option value="-1" disabled>choose</option>
    <option v-for="(choice, index) in row.choices" :key="index" :value="index">{{ String(choice) }}</option>
  </select>
  <input v-else-if="row.secret" :id="id" :disabled="disabled" :aria-label="label ?? row.label" type="password" autocomplete="new-password" :placeholder="row.isSet ? 'set, type to change' : 'not set'" @input="emit('update:modelValue', targetOf($event as Event).value)" />
  <input v-else :id="id" :disabled="disabled" :aria-label="label ?? row.label" type="text" :value="String(modelValue ?? '')" @input="emit('update:modelValue', targetOf($event as Event).value)" />
</template>

<style scoped>
.number {
  align-items: center;
  display: inline-flex;
  gap: 0.5rem;
}

.number input {
  width: 7rem;
}

small {
  color: var(--f1-quiet);
}

/* One with long texts does not take the room of its name. */
select {
  max-width: 15rem;
  min-width: 9rem;
  width: 100%;
}
</style>

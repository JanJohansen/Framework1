<script setup lang="ts">
import { NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput, NumberFieldRoot } from "reka-ui";
defineProps<{ modelValue: number; min?: number; max?: number; step?: number; unit?: string; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: number] }>();
</script>
<template>
  <span class="number">
    <NumberFieldRoot class="stepper" :model-value="modelValue" :min="min" :max="max" :step="step" :disabled="disabled" @update:model-value="(value) => emit('update:modelValue', value as number)">
      <NumberFieldDecrement aria-label="Less">−</NumberFieldDecrement><NumberFieldInput :aria-label="label" /><NumberFieldIncrement aria-label="More">+</NumberFieldIncrement>
    </NumberFieldRoot>
    <small>{{ unit }}</small>
  </span>
</template>

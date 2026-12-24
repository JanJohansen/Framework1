<script setup lang="ts">
import { ref, watch } from "vue";
const props = defineProps<{ modelValue: number; min: number; max: number; step?: number; unit?: string; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: number] }>();
const shown = ref(props.modelValue);
watch(() => props.modelValue, (value) => (shown.value = value));
const numberOf = (event: Event) => Number((event.target as HTMLInputElement).value);
</script>
<template>
  <span class="range">
    <input type="range" :min="min" :max="max" :step="step ?? 1" :value="shown" :aria-label="label" :disabled="disabled" :style="{ '--part': `${((shown - min) / (max - min)) * 100}%` }" @input="shown = numberOf($event)" @change="emit('update:modelValue', numberOf($event))" />
    <output>{{ shown }}<small>{{ unit }}</small></output>
  </span>
</template>

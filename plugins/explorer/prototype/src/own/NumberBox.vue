<script setup lang="ts">
defineProps<{ modelValue: number; min?: number; max?: number; step?: number; unit?: string; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: number] }>();
</script>
<template>
  <span class="number"><input type="number" :min="min" :max="max" :step="step ?? 'any'" :value="modelValue" :aria-label="label" :disabled="disabled" @change="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))" /><small>{{ unit }}</small></span>
</template>

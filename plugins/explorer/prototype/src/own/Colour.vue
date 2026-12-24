<script setup lang="ts">
defineProps<{ modelValue: string; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
</script>
<template>
  <label class="colour"><input type="color" :value="modelValue" :aria-label="label" :disabled="disabled" @change="emit('update:modelValue', ($event.target as HTMLInputElement).value)" />{{ modelValue }}</label>
</template>

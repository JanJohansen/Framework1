<script setup lang="ts">
defineProps<{ modelValue: string; choices: string[]; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
</script>
<template>
  <select class="choice" :value="modelValue" :aria-label="label" :disabled="disabled" @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
    <option v-for="choice in choices" :key="choice">{{ choice }}</option>
  </select>
</template>

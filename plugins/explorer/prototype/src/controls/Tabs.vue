<script setup lang="ts">
defineProps<{ modelValue: string; options: { value: string; label: string; count?: number }[]; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
</script>
<template>
  <div class="tabs" role="group" :aria-label="label">
    <button v-for="option in options" :key="option.value" type="button" :aria-pressed="option.value === modelValue" @click="emit('update:modelValue', option.value)">{{ option.label }}<span v-if="option.count !== undefined" class="count">{{ option.count }}</span></button>
  </div>
</template>

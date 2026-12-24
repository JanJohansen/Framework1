<script setup lang="ts">
import { ToggleGroupItem, ToggleGroupRoot } from "reka-ui";
defineProps<{ modelValue: string; options: { value: string; label: string; count?: number }[]; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
</script>
<template>
  <ToggleGroupRoot class="tabs" type="single" :model-value="modelValue" :aria-label="label" @update:model-value="(value) => value && emit('update:modelValue', value as string)">
    <ToggleGroupItem v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}<span v-if="option.count !== undefined" class="count">{{ option.count }}</span></ToggleGroupItem>
  </ToggleGroupRoot>
</template>

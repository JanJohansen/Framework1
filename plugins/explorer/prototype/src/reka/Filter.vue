<script setup lang="ts">
import { CheckboxIndicator, CheckboxRoot, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
const props = defineProps<{ modelValue: string[]; options: { value: string; count: number }[]; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string[]] }>();
const toggle = (value: string) => emit("update:modelValue", props.modelValue.includes(value) ? props.modelValue.filter((other) => other !== value) : [...props.modelValue, value]);
</script>
<template>
  <PopoverRoot>
    <PopoverTrigger class="filter-button" :class="{ active: modelValue.length }">{{ label }}<span v-if="modelValue.length" class="count">{{ modelValue.length }}</span></PopoverTrigger>
    <PopoverPortal>
      <PopoverContent class="menu floating" align="start" :side-offset="4">
        <label v-for="option in options" :key="option.value"><CheckboxRoot class="box" :model-value="modelValue.includes(option.value)" @update:model-value="toggle(option.value)"><CheckboxIndicator>✓</CheckboxIndicator></CheckboxRoot><span>{{ option.value }}</span><small>{{ option.count }}</small></label>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

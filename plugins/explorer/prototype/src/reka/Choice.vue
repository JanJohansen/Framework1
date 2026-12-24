<script setup lang="ts">
import { SelectContent, SelectItem, SelectItemIndicator, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from "reka-ui";
defineProps<{ modelValue: string; choices: string[]; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
</script>
<template>
  <SelectRoot :model-value="modelValue" :disabled="disabled" @update:model-value="(value) => emit('update:modelValue', value as string)">
    <SelectTrigger class="choice" :aria-label="label"><SelectValue /></SelectTrigger>
    <SelectPortal>
      <SelectContent class="menu floating" position="popper" :side-offset="4">
        <SelectViewport>
          <SelectItem v-for="choice in choices" :key="choice" :value="choice" class="item"><SelectItemIndicator class="check">✓</SelectItemIndicator><SelectItemText>{{ choice }}</SelectItemText></SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from "reka-ui";
defineProps<{ modelValue: boolean; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();
</script>
<template>
  <SwitchRoot class="toggle" :model-value="modelValue" :aria-label="label" :disabled="disabled" @update:model-value="(value) => emit('update:modelValue', value as boolean)"><span class="track"><SwitchThumb class="thumb" /></span>{{ modelValue }}</SwitchRoot>
</template>

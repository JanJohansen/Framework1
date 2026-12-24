<script setup lang="ts">
/**
 * The control for a field of the configuration, an input or an argument, which fits its value type. A secret text is typed in and never shown. A text
 * gives its value as it is typed, and everything else when the user is done, so that an untouched control sends nothing.
 */
import { ValueControl } from "@f1/sdk/vue";
import type { ConfigRow } from "./configuration.ts";

const { row, id, modelValue, disabled = false } = defineProps<{ row: ConfigRow; id: string; modelValue: unknown; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
</script>

<template>
  <input v-if="row.secret" :id="id" :disabled="disabled" :aria-label="row.label" type="password" autocomplete="new-password" :placeholder="row.isSet ? 'set, type to change' : 'not set'" @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)" />
  <ValueControl v-else :id="id" :label="row.label" :value-type="row.valueType" :model-value="modelValue" :disabled="disabled" @update:model-value="(value) => emit('update:modelValue', value)" />
</template>

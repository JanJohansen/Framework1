<script setup lang="ts">
/**
 * A colour, shown as a field that opens the colour chooser of the browser. It emits the colour when the user is done choosing, so that not
 * every colour on the way is sent. Without a value it says so, since the chooser itself would show black.
 */
import { computed } from "vue";
import { colorText, colorValue } from "./color.ts";

const { id, label, modelValue, disabled = false } = defineProps<{ id: string; label: string; modelValue: unknown; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: { red: number; green: number; blue: number }] }>();
const text = computed(() => colorText(modelValue));
</script>

<template>
  <span class="color">
    <input :id="id" type="color" :aria-label="label" :value="text ?? '#000000'" :disabled="disabled" @change="emit('update:modelValue', colorValue(($event.target as HTMLInputElement).value))" />
    <span v-if="text === undefined" class="unset">not set yet</span>
  </span>
</template>

<style scoped>
.color {
  align-items: center;
  display: flex;
  gap: 0.5rem;
}

input {
  background: none;
  border: 1px solid var(--f1-quiet);
  border-radius: 0.4rem;
  height: 2rem;
  padding: 0.15rem;
  width: 4.5rem;
}

.unset {
  color: var(--f1-quiet);
  font-size: 0.75rem;
}
</style>

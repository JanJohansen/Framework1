<script setup lang="ts">
/**
 * The control for a strength, instead of the slider that a number between two others has: bars that are higher the more there is. Below them is an ordinary slider that nobody sees, so that the keyboard,
 * a finger and a screen reader work as with any other. The bars follow at once, and there is a new value when the user lets go.
 */
import { computed, ref, watch } from "vue";
import { strength } from "../types/index.ts";

const { id, label, modelValue, disabled = false } = defineProps<{ id?: string; label: string; modelValue?: number; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: number] }>();

const { min, max, step } = strength.valueType;
/** Where the user has moved it to, until they let go. */
const moved = ref<number>();
const shown = computed(() => moved.value ?? modelValue);
const numberIn = (event: Event) => Number((event.target as HTMLInputElement).value);

function letGo(event: Event) {
  emit("update:modelValue", numberIn(event));
  moved.value = undefined;
}
watch(() => modelValue, () => (moved.value = undefined));
</script>

<template>
  <span class="strength" :class="{ disabled }">
    <span v-for="bar in max" :key="bar" class="bar" :class="{ filled: shown !== undefined && bar <= shown }" :style="{ height: `${(bar / max) * 100}%` }" aria-hidden="true" />
    <input :id="id" type="range" :min="min" :max="max" :step="step" :disabled="disabled" :aria-label="label" :aria-valuetext="shown === undefined ? 'not set yet' : `${shown} of ${max}`" :value="shown ?? min" @input="moved = numberIn($event)" @change="letGo" />
  </span>
</template>

<style scoped>
.strength {
  align-items: end;
  border-radius: var(--f1-radius);
  box-sizing: border-box;
  display: inline-flex;
  gap: var(--f1-step);
  height: var(--f1-control);
  padding: var(--f1-step);
  position: relative;
}

.strength:focus-within:has(:focus-visible) {
  outline: 2px solid var(--f1-accent);
}

.bar {
  background: var(--f1-raised);
  border: 1px solid var(--f1-border);
  border-radius: calc(var(--f1-radius) / 2);
  box-sizing: border-box;
  width: 1.1rem;
}

.filled {
  background: var(--f1-accent);
  border-color: var(--f1-accent);
}

.disabled .bar {
  opacity: 0.5;
}

input {
  cursor: pointer;
  height: 100%;
  inset: 0;
  margin: 0;
  opacity: 0;
  position: absolute;
  width: 100%;
}

input:disabled {
  cursor: default;
}
</style>

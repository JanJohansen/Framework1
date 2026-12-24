<script setup lang="ts">
/**
 * A slider for a number with a lowest and a highest value, such as a brightness in percent. It shows the value with its unit as it moves,
 * and emits the value only when the user lets go, so that a move does not send a command for every step. The shown value stays where the
 * user left it until the parent has the new value, so the thumb does not jump back in between.
 */
import { computed, ref, watch } from "vue";

const { id, label, modelValue, min, max, step = 1, unit, disabled = false } = defineProps<{
  id: string;
  label: string;
  modelValue: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: number] }>();

/** The value the user has moved to and let go of, until the parent has the same value. */
const released = ref<number>();
watch(
  () => modelValue,
  () => (released.value = undefined),
);

/** What the slider shows: the value the user let go of, or else the value of the parent. */
const shown = computed(() => released.value ?? modelValue);

/** Shows the value while the user moves the thumb. Only the value on release is emitted. */
function moving(event: Event) {
  released.value = Number((event.target as HTMLInputElement).value);
}

/** Sends the value the user let go of. */
function onRelease(event: Event) {
  const value = Number((event.target as HTMLInputElement).value);
  released.value = value;
  emit("update:modelValue", value);
}
</script>

<template>
  <span class="slider">
    <input :id="id" type="range" :min="min" :max="max" :step="step" :value="shown" :aria-label="label" :disabled="disabled" @input="moving" @change="onRelease" />
    <output :for="id">{{ shown }}<span v-if="unit"> {{ unit }}</span></output>
  </span>
</template>

<style scoped>
.slider {
  align-items: center;
  display: inline-flex;
  gap: 0.5rem;
}

input[type="range"] {
  accent-color: var(--f1-accent);
  width: 10rem;
}

output {
  color: var(--f1-text);
  font-variant-numeric: tabular-nums;
  min-width: 4.5rem;
}
</style>

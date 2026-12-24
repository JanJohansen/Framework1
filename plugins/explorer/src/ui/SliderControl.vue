<script setup lang="ts">
/**
 * A slider for a number with a lowest and a highest value, such as a brightness in percent. It shows the value with its unit as it moves,
 * and emits the value only when the user lets go, so that a move does not send a command for every step. The shown value stays where the
 * user left it until the parent has the new value, so the thumb does not jump back in between. Until a value is set, it says so instead
 * of showing the lowest value as if it were set.
 */
import { computed, ref, watch } from "vue";

const { id, label, modelValue, min, max, step = 1, unit, disabled = false } = defineProps<{
  id: string;
  label: string;
  /** The value that is set, or `undefined` while nothing is. */
  modelValue?: number;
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
/** The text that a screen reader reads for the value, which the output below does not announce. */
const valueText = computed(() => (shown.value === undefined ? "not set yet" : `${shown.value}${unit ? ` ${unit}` : ""}`));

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
    <span class="track">
      <input :id="id" type="range" :min="min" :max="max" :step="step" :value="shown ?? min" :aria-label="label" :aria-valuetext="valueText" :disabled="disabled" @input="moving" @change="onRelease" />
      <span class="ends" aria-hidden="true"><span>{{ min }}{{ unit ? ` ${unit}` : "" }}</span><span>{{ max }}{{ unit ? ` ${unit}` : "" }}</span></span>
    </span>
    <output :for="id" aria-hidden="true" :class="{ unset: shown === undefined }">{{ shown === undefined ? "not set yet" : valueText }}</output>
  </span>
</template>

<style scoped>
.slider {
  align-items: center;
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.6rem;
  max-width: 100%;
}

.track {
  display: inline-flex;
  flex-direction: column;
  width: min(12rem, 100%);
}

input[type="range"] {
  accent-color: var(--f1-accent);
  width: 100%;
}

.ends {
  color: var(--f1-quiet);
  display: flex;
  font-size: 0.75rem;
  justify-content: space-between;
}

output {
  color: var(--f1-text);
  font-variant-numeric: tabular-nums;
  min-width: 5rem;
}

.unset {
  color: var(--f1-quiet);
}
</style>

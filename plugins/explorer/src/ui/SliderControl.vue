<script setup lang="ts">
/**
 * A slider for a number with a lowest and a highest value, such as a brightness in percent. Below the track it shows the lowest value,
 * the value itself, and the highest value, so the range and the current value are in one place. It emits the value only when the user lets
 * go, so that a move does not send a command for every step. The shown value stays where the user left it until the parent has the new
 * value, so the thumb does not jump back in between. Until a value is set, it says so instead of showing the lowest value as if it were set.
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
/** A value with its unit, such as `40 %`. */
function withUnit(value: number): string {
  return unit ? `${value} ${unit}` : String(value);
}
/** The text that a screen reader reads for the value. The visible text under the track is hidden from it. */
const valueText = computed(() => (shown.value === undefined ? "not set yet" : withUnit(shown.value)));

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
    <input :id="id" type="range" :min="min" :max="max" :step="step" :value="shown ?? min" :aria-label="label" :aria-valuetext="valueText" :disabled="disabled" @input="moving" @change="onRelease" />
    <span class="ends" aria-hidden="true">
      <span>{{ withUnit(min) }}</span>
      <span class="value" :class="{ unset: shown === undefined }">{{ valueText }}</span>
      <span>{{ withUnit(max) }}</span>
    </span>
  </span>
</template>

<style scoped>
.slider {
  display: flex;
  flex-direction: column;
  max-width: 16rem;
  min-width: 10rem;
  width: 100%;
}

input[type="range"] {
  accent-color: var(--f1-accent);
  width: 100%;
}

.ends {
  color: var(--f1-quiet);
  display: grid;
  font-size: 0.75rem;
  grid-template-columns: 1fr auto 1fr;
}

.ends > :first-child {
  justify-self: start;
}

.ends > :last-child {
  justify-self: end;
}

.value {
  color: var(--f1-text);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.unset {
  color: var(--f1-quiet);
  font-weight: normal;
}
</style>

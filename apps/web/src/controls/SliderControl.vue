<script setup lang="ts">
/**
 * A slider for a number with a lowest and a highest value, such as a brightness in percent, with the value to the right of it. It emits the
 * value only when the user lets go, or stops using the arrow keys, so that a move does not send a command for every step. The shown value
 * stays where the user left it until the parent has the new value, so the thumb does not jump back in between. Until a value is set, it
 * says so instead of showing the lowest value as if it were set.
 */
import { computed, ref, watch } from "vue";
import { useSettled } from "./use-settled.ts";

const { id, label, modelValue, min, max, step = 1, unit, disabled = false } = defineProps<{
  id?: string;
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

/** The value that the user has moved to, until the parent has a new one. */
const moved = ref<number>();
const { settle, flush, isWaiting } = useSettled(() => moved.value !== undefined && emit("update:modelValue", moved.value));
watch(
  () => modelValue,
  () => {
    if (!isWaiting()) moved.value = undefined;
  },
);

/** What the slider shows: the value the user moved to, or else the value of the parent. */
const shown = computed(() => moved.value ?? modelValue);
/** The text that a screen reader reads for the value. The visible text is hidden from it. */
const valueText = computed(() => (shown.value === undefined ? "not set yet" : unit ? `${shown.value} ${unit}` : String(shown.value)));
/** How much of the track is before the thumb, which has the accent colour. */
const part = computed(() => (shown.value === undefined || max === min ? 0 : ((shown.value - min) / (max - min)) * 100));

/** A browser says that a slider has changed after each step of an arrow key, and after a whole move of the mouse. */
const isByKey = ref(false);

function moving(event: Event) {
  moved.value = Number((event.target as HTMLInputElement).value);
}

function changed(event: Event) {
  moving(event);
  if (isByKey.value) settle();
  else flush(true);
}
</script>

<template>
  <span class="slider" data-frame>
    <input
      :id="id"
      type="range"
      :min="min"
      :max="max"
      :step="step"
      :value="shown ?? min"
      :aria-label="label"
      :aria-valuetext="valueText"
      :disabled="disabled"
      :style="{ '--part': `${part}%` }"
      @keydown="isByKey = true"
      @pointerdown="isByKey = false"
      @input="moving"
      @change="changed"
      @blur="flush()"
    />
    <span class="value" :class="{ unset: shown === undefined }" aria-hidden="true">{{ shown ?? "not set yet" }}<small v-if="unit && shown !== undefined">{{ unit }}</small></span>
    <span v-if="moved !== undefined" class="moving" :style="{ left: `${part}%` }" aria-hidden="true">{{ moved }}{{ unit ? ` ${unit}` : "" }}</span>
  </span>
</template>

<style scoped>
.slider {
  align-items: center;
  display: grid;
  gap: 0.7rem;
  flex: 1 1 auto;
  /* What is around it can let it be wider, or without a place for the number. */
  grid-template-columns: var(--f1-slider-columns, minmax(3rem, 11rem) minmax(3.6rem, auto));
  min-width: 0;
  position: relative;
}

input {
  appearance: none;
  background: none;
  min-width: 0;
  width: 100%;
}

input::-webkit-slider-runnable-track {
  background: linear-gradient(var(--f1-accent), var(--f1-accent)) 0 / var(--part) 100% no-repeat var(--f1-raised);
  border-radius: 1rem;
  height: 0.4rem;
}

input::-moz-range-track {
  background: linear-gradient(var(--f1-accent), var(--f1-accent)) 0 / var(--part) 100% no-repeat var(--f1-raised);
  border-radius: 1rem;
  height: 0.4rem;
}

input::-webkit-slider-thumb {
  appearance: none;
  background: var(--f1-accent);
  border: 3px solid var(--f1-card);
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--f1-accent);
  box-sizing: border-box;
  height: 1.1rem;
  margin-top: -0.35rem;
  width: 1.1rem;
}

input::-moz-range-thumb {
  background: var(--f1-accent);
  border: 3px solid var(--f1-card);
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--f1-accent);
  box-sizing: border-box;
  height: 1.1rem;
  width: 1.1rem;
}

/* What is around it can leave out the number, when it is beside the slider already. While the user moves the slider, the number is then above it. */
.value {
  display: var(--f1-slider-number, inline);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

small {
  color: var(--f1-quiet);
  font-size: 0.8em;
  margin-left: 0.25rem;
}

.value.unset {
  color: var(--f1-quiet);
  display: inline;
}

.moving {
  background: var(--f1-text);
  border-radius: 0.3rem;
  bottom: calc(50% + 0.6rem);
  color: var(--f1-surface);
  font-size: 0.75rem;
  padding: 0 0.35rem;
  pointer-events: none;
  position: absolute;
  transform: translateX(-50%);
  white-space: nowrap;
  z-index: 5;
}
</style>

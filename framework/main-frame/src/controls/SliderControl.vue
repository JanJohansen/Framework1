<script setup lang="ts">
/**
 * A slider for a number with a lowest and a highest value, such as a brightness in percent, with the value to the right of it. It emits the
 * value only when the user lets go, or stops using the arrow keys, so that a move does not send a command for every step. The shown value
 * stays where the user left it until the parent has the new value, so the thumb does not jump back in between. Until a value is set, it
 * says so instead of showing the lowest value as if it were set. A click on the number
 * shows a field in its place where it is typed. So does a double click on the slider, or Enter, since the number is not always shown.
 */
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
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
/** How much of the track is before the thumb, which has the accent colour, or that of `--f1-control-fill`, as in `SwitchControl`. */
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

const slider = useTemplateRef("slider");
const field = useTemplateRef("field");
/** Whether the field is there instead of the slider. */
const isTyping = ref(false);

async function startTyping() {
  if (disabled || isTyping.value) return;
  isTyping.value = true;
  await nextTick();
  field.value?.select();
}

/** The field goes away, and the slider has the focus again if the user has not left it. */
async function stopTyping(isLeft: boolean) {
  isTyping.value = false;
  await nextTick();
  if (!isLeft) slider.value?.focus();
}

/** The user is done with the field. An empty one leaves the number as it is. */
function typed(isLeft: boolean) {
  // The field is also left when it goes away.
  if (!isTyping.value) return;
  const text = field.value?.value ?? "";
  void stopTyping(isLeft);
  if (text === "") return;
  const number = nearest(text);
  if (number === shown.value) return;
  moved.value = number;
  flush(true);
}

/** The number that the slider would have, which is within its limits and a whole number of steps. The browser knows the rules. */
function nearest(text: string): number {
  const range = Object.assign(document.createElement("input"), { type: "range", min: String(min), max: String(max), step: String(step) });
  range.value = text;
  return Number(range.value);
}
</script>

<template>
  <span class="slider" data-frame data-own-pointer @dblclick="startTyping">
    <span v-if="isTyping" class="typing">
      <input ref="field" type="number" :min="min" :max="max" step="any" :value="shown" :aria-label="label" @keydown.enter.stop.prevent="typed(false)" @keydown.esc.stop.prevent="stopTyping(false)" @blur="typed(true)" />
      <small v-if="unit">{{ unit }}</small>
    </span>
    <input
      v-show="!isTyping"
      :id="id"
      ref="slider"
      title="Double-click to type a number"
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
      @keydown.enter.stop.prevent="startTyping"
      @pointerdown="isByKey = false"
      @input="moving"
      @change="changed"
      @blur="flush()"
    />
    <span v-show="!isTyping" class="value" :class="{ unset: shown === undefined, disabled }" :title="disabled ? undefined : 'Click to type a number'" aria-hidden="true" @click="startTyping">{{ shown ?? "not set yet" }}<small v-if="unit && shown !== undefined">{{ unit }}</small></span>
    <span v-if="moved !== undefined && !isTyping" class="moving" :style="{ left: `${part}%` }" aria-hidden="true">{{ moved }}{{ unit ? ` ${unit}` : "" }}</span>
  </span>
</template>

<style scoped>
/* In the same layer as the common look, so that a theme can change the shape with a rule that is more precise. */
@layer f1 {
  .slider {
    align-items: center;
    display: grid;
    gap: calc(var(--f1-step) * 3);
    flex: 1 1 auto;
    /* What is around it can let it be wider, or without a place for the number. */
    grid-template-columns: var(--f1-slider-columns, minmax(3rem, 11rem) minmax(3.6rem, auto));
    min-width: 0;
    position: relative;
    /* Two taps are a double click, and do not enlarge the page. */
    touch-action: manipulation;
  }

  .typing {
    align-items: center;
    display: flex;
    grid-column: 1 / -1;
    min-width: 0;
  }

  .typing input {
    flex: 0 1 7rem;
    min-width: 0;
  }

  input[type="range"] {
    appearance: none;
    background: none;
    min-width: 0;
    width: 100%;
  }

  input::-webkit-slider-runnable-track {
    background: linear-gradient(to right, var(--f1-control-fill, var(--f1-accent)) var(--part), var(--f1-border) var(--part));
    border-radius: 100vmax;
    height: 0.3125rem;
  }

  input::-moz-range-track {
    background: linear-gradient(to right, var(--f1-control-fill, var(--f1-accent)) var(--part), var(--f1-border) var(--part));
    border-radius: 100vmax;
    height: 0.3125rem;
  }

  input::-webkit-slider-thumb {
    appearance: none;
    background: var(--f1-text);
    border: none;
    border-radius: 50%;
    box-shadow: var(--f1-shadow-node);
    height: 1rem;
    margin-top: calc((0.3125rem - 1rem) / 2);
    width: 1rem;
  }

  input::-moz-range-thumb {
    background: var(--f1-text);
    border: none;
    border-radius: 50%;
    box-shadow: var(--f1-shadow-node);
    height: 1rem;
    width: 1rem;
  }

  /* What is around it can leave out the number, when it is beside the slider already. While the user moves the slider, the number is then above it. */
  .value {
    cursor: text;
    display: var(--f1-slider-number, inline);
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }

  small {
    color: var(--f1-quiet);
    font-size: 0.8em;
    margin-left: var(--f1-step);
  }

  .value.unset {
    color: var(--f1-quiet);
    display: inline;
  }

  .value.disabled {
    cursor: inherit;
  }

  .moving {
    background: var(--f1-text);
    border-radius: calc(var(--f1-radius) / 2);
    bottom: calc(50% + 0.6rem);
    color: var(--f1-surface);
    font-size: var(--f1-text-small);
    padding: 0 calc(var(--f1-step) * 1.5);
    pointer-events: none;
    position: absolute;
    transform: translateX(-50%);
    white-space: nowrap;
    z-index: 5;
  }
}
</style>

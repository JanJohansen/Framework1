<script setup lang="ts">
/**
 * A colour, shown as a small field that opens a menu. The menu has some ready colours, and one field with all of them: sideways changes the
 * colour, and up mixes in white. Nothing in it makes the colour darker, since how bright a lamp is, is an input of its own. The colour is
 * emitted when the user lets go of the mouse, or stops using the arrow keys, so that not every colour on the way is sent.
 */
import { computed, ref, useTemplateRef, watch } from "vue";
import { colorText, colorValue, type RgbColor } from "@f1/sdk";
import { useClosingMenu } from "@f1/sdk/vue";
import { colorAt, placeOfColor, readyColors, type ColorPlace } from "./color-field.ts";
import { useSettled } from "./use-settled.ts";

const { id, label, modelValue, disabled = false } = defineProps<{ id?: string; label: string; modelValue?: unknown; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: RgbColor] }>();

/** The colour that the object has, or `undefined` while it has none. */
const given = computed(() => colorText(modelValue));
/** Where the user has moved to, until the parent has a new colour. */
const moved = ref<ColorPlace>();
const place = computed(() => moved.value ?? (given.value === undefined ? { hue: 0, strength: 0 } : placeOfColor(given.value)));
const shown = computed(() => (moved.value ? colorAt(moved.value) : given.value));

const menu = useTemplateRef<HTMLDetailsElement>("menu");
const field = useTemplateRef<HTMLElement>("field");
useClosingMenu(menu);
const isMoving = ref(false);
const { settle, flush, isWaiting } = useSettled(() => shown.value !== undefined && emit("update:modelValue", colorValue(shown.value)));
// Not while the user is still choosing, since a lamp can change its colour by itself meanwhile.
watch(given, () => {
  if (!isMoving.value && !isWaiting()) moved.value = undefined;
});
const within = (value: number, highest: number) => Math.min(highest, Math.max(0, value));
/** 360 is red again, so the right edge stops just before it. */
const lastHue = 359;

/** What opens below the last thing on the screen would not be seen. */
function toggled() {
  if (menu.value?.open) menu.value.querySelector(".menu")?.scrollIntoView({ block: "nearest" });
}

function moveTo({ clientX, clientY }: PointerEvent) {
  const { left, top, width, height } = field.value!.getBoundingClientRect();
  moved.value = { hue: within((clientX - left) / width, 1) * lastHue, strength: within((clientY - top) / height, 1) };
}

function press(event: PointerEvent) {
  // The mouse can then leave the field without letting go of the colour.
  field.value!.setPointerCapture(event.pointerId);
  isMoving.value = true;
  moveTo(event);
}

function release() {
  if (isMoving.value) flush(true);
  isMoving.value = false;
}

const steps: Record<string, readonly [hue: number, strength: number]> = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] };
function moveByKey(event: KeyboardEvent) {
  const step = steps[event.key];
  if (step === undefined) return;
  event.preventDefault();
  moved.value = { hue: within(place.value.hue + step[0], lastHue), strength: within(place.value.strength + step[1], 1) };
  settle();
}

function choose(color: string) {
  moved.value = placeOfColor(color);
  flush(true);
}
</script>

<template>
  <details ref="menu" class="color" data-frame :inert="disabled" @toggle="toggled">
    <summary :id="id" :aria-label="`${label}: ${shown ?? 'not set yet'}`" :aria-disabled="disabled">
      <span v-if="shown === undefined" class="unset">not set yet</span>
      <span v-else class="swatch" :style="{ background: shown }" />
    </summary>
    <div class="menu">
      <div class="ready">
        <button v-for="{ color, name } in readyColors" :key="color" type="button" :style="{ background: color }" :title="name" :aria-label="name" @click="choose(color)" />
      </div>
      <div
        ref="field"
        class="field"
        role="slider"
        tabindex="0"
        :aria-label="`${label}, left and right for the colour, up for more white`"
        :aria-valuenow="Math.round(place.hue)"
        aria-valuemin="0"
        :aria-valuemax="lastHue"
        :aria-valuetext="shown ?? 'not set yet'"
        @pointerdown="press"
        @pointermove="isMoving && moveTo($event)"
        @pointerup="release"
        @pointercancel="release"
        @keydown="moveByKey"
        @blur="flush()"
      >
        <span v-if="shown !== undefined" class="point" :style="{ left: `${(place.hue / lastHue) * 100}%`, top: `${place.strength * 100}%`, background: colorAt(place) }" />
      </div>
      <p class="hint"><span>↑ more white</span><span>↓ stronger colour</span></p>
    </div>
  </details>
</template>

<style scoped>
.color[inert] {
  opacity: 0.5;
}

summary {
  align-items: center;
  background: var(--f1-surface);
  border: 1px solid var(--f1-border);
  border-radius: var(--f1-radius);
  box-sizing: border-box;
  cursor: pointer;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  list-style: none;
  min-height: var(--f1-control);
  padding: var(--f1-step) calc(var(--f1-step) * 2.5);
}

summary::-webkit-details-marker {
  display: none;
}

summary::after {
  color: var(--f1-quiet);
  content: "▾";
}

.unset {
  color: var(--f1-quiet);
}

.swatch {
  border: 1px solid var(--f1-border);
  border-radius: calc(var(--f1-radius) / 2);
  height: 1.1rem;
  width: 2.4rem;
}

/* It is placed in what is around the control, which must have a `position`, so that it is never wider than there is room for. */
.menu {
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-card-radius);
  box-shadow: var(--f1-shadow-menu);
  box-sizing: border-box;
  display: grid;
  gap: calc(var(--f1-step) * 3);
  max-width: 100%;
  padding: calc(var(--f1-step) * 3);
  position: absolute;
  right: 0;
  top: calc(100% + 0.3rem);
  width: 17.5rem;
  z-index: 20;
}

.ready {
  display: grid;
  gap: calc(var(--f1-step) * 1.5);
  grid-template-columns: repeat(auto-fit, minmax(max(1.4rem, var(--f1-control) - 0.7rem), 1fr));
}

.ready button {
  border-color: var(--f1-border);
  border-radius: calc(var(--f1-radius) / 2);
  min-height: 0;
  padding: 0;
  aspect-ratio: 1;
}

.field {
  background: linear-gradient(to bottom, #fff, #fff0), linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
  border-radius: var(--f1-radius);
  cursor: crosshair;
  height: 9rem;
  position: relative;
  touch-action: none;
}

.point {
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.6);
  box-sizing: border-box;
  height: 1.3rem;
  pointer-events: none;
  position: absolute;
  translate: -50% -50%;
  width: 1.3rem;
}

.hint {
  color: var(--f1-quiet);
  display: flex;
  font-size: var(--f1-text-small);
  justify-content: space-between;
  margin: 0;
}

/* Two rows of ready colours, so that each is large enough for a finger. */
@media (max-width: 700px), (pointer: coarse) {
  .ready {
    grid-template-columns: repeat(5, 2.75rem);
    justify-content: space-between;
  }
}
</style>

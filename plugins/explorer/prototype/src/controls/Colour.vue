<script setup lang="ts">
/**
 * A colour for a light. Everything is in one field: the colour from left to right, and from white at the top to the full colour at the
 * bottom. There is no black in it, since how bright a light is, is a port of its own. It is sent when the user lets go.
 */
import { computed, onScopeDispose, ref, watch } from "vue";
const props = defineProps<{ modelValue: string; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const presets = [["#ffb46b", "Warm white"], ["#ffffff", "White"], ["#ff3b30", "Red"], ["#ff9500", "Orange"], ["#34e05a", "Green"], ["#2ec4ff", "Light blue"], ["#3355ff", "Blue"], ["#c04dff", "Purple"], ["#ff5fa8", "Pink"]] as const;

/** `hue` is from 0 to 360, and `strength` from 0, which is white, to 1. */
function placeOf(hex: string) {
  const [red, green, blue] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)) as [number, number, number];
  const most = Math.max(red, green, blue), spread = most - Math.min(red, green, blue);
  if (spread === 0) return { hue: 0, strength: 0 };
  const sixth = most === red ? ((green - blue) / spread + 6) % 6 : most === green ? (blue - red) / spread + 2 : (red - green) / spread + 4;
  return { hue: sixth * 60, strength: spread / most };
}
function hexAt({ hue, strength }: { hue: number; strength: number }) {
  const part = (offset: number) => { const step = (offset + hue / 60) % 6; return Math.round(255 * (1 - strength * Math.max(0, Math.min(step, 4 - step, 1)))).toString(16).padStart(2, "0"); };
  return `#${part(5)}${part(3)}${part(1)}`;
}
const place = ref(placeOf(props.modelValue));
watch(() => props.modelValue, (value) => { if (value !== hexAt(place.value)) place.value = placeOf(value); });
const shown = computed(() => hexAt(place.value));
const menu = ref<HTMLDetailsElement>(), field = ref<HTMLElement>();
const isMoving = ref(false);
const within = (value: number, most: number) => Math.min(most, Math.max(0, value));

function point(event: PointerEvent) {
  const { left, top, width, height } = field.value!.getBoundingClientRect();
  place.value = { hue: within((event.clientX - left) / width, 1) * 359, strength: within((event.clientY - top) / height, 1) };
}
function press(event: PointerEvent) {
  field.value!.setPointerCapture(event.pointerId);
  isMoving.value = true;
  point(event);
}
function release() {
  if (isMoving.value) emit("update:modelValue", shown.value);
  isMoving.value = false;
}
function key(event: KeyboardEvent) {
  const move = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[event.key];
  if (!move) return;
  event.preventDefault();
  place.value = { hue: within(place.value.hue + move[0]!, 359), strength: within(place.value.strength + move[1]!, 1) };
  emit("update:modelValue", shown.value);
}
function choose(value: string) {
  place.value = placeOf(value);
  emit("update:modelValue", value);
}
const close = (event: Event) => {
  if (menu.value?.open && (event instanceof KeyboardEvent ? event.key === "Escape" : !menu.value.contains(event.target as Node))) menu.value.open = false;
};
document.addEventListener("pointerdown", close);
document.addEventListener("keydown", close);
onScopeDispose(() => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); });
</script>
<template>
  <details ref="menu" class="colour-menu" :inert="disabled">
    <summary class="colour" :aria-label="`${label}: ${shown}`"><span class="swatch" :style="{ background: shown }" /></summary>
    <div class="menu picker">
      <div class="presets"><button v-for="[value, name] in presets" :key="value" type="button" class="swatch" :style="{ background: value }" :title="name" :aria-label="name" @click="choose(value)" /></div>
      <div ref="field" class="field" role="slider" tabindex="0" :aria-label="`${label}, left and right for the colour, up for more white`" :aria-valuenow="Math.round(place.hue)" aria-valuemin="0" aria-valuemax="359" :aria-valuetext="shown" @pointerdown="press" @pointermove="isMoving && point($event)" @pointerup="release" @pointercancel="release" @keydown="key">
        <span class="field-point" :style="{ left: `${(place.hue / 359) * 100}%`, top: `${place.strength * 100}%`, background: shown }" />
      </div>
      <p class="field-hint"><span>↑ more white</span><span>↓ stronger colour</span></p>
    </div>
  </details>
</template>

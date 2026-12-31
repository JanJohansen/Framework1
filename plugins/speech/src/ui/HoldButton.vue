<script setup lang="ts">
/** A button that does something for as long as it is held, with the mouse, a finger, or the space bar. */
import { computed, onBeforeUnmount } from "vue";
import { Icon } from "@f1/sdk/vue";
import { microphonePath } from "./drawings.ts";

const { isOpening, isListening, loudness = 0, disabled } = defineProps<{ /** Held, but the microphone is not open yet. */ isOpening: boolean; isListening: boolean; /** How loud it is now, from 0 to 1. The button glows with it, so that one sees that the microphone works. */ loudness?: number; disabled?: boolean }>();
const emit = defineEmits<{ begin: []; end: [] }>();
let isHeld = false;
/** A quiet room is above 0 too, and does not glow. */
const glow = computed(() => (isListening ? Math.max(0, Math.min(1, (loudness - 0.25) / 0.5)) : 0));

function begin() {
  if (isHeld || disabled) return;
  isHeld = true;
  emit("begin");
}
function end() {
  if (!isHeld) return;
  isHeld = false;
  emit("end");
}
function press(event: PointerEvent) {
  if (event.button !== 0) return;
  // Letting go is then noticed wherever the finger is.
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  begin();
}
onBeforeUnmount(end);
</script>

<template>
  <button
    type="button" class="with-icon hold" :class="{ listening: isListening }" :style="{ '--loudness': glow.toFixed(2) }" :disabled="disabled" :aria-pressed="isOpening || isListening"
    @pointerdown="press" @pointerup="end" @pointercancel="end" @lostpointercapture="end" @contextmenu.prevent
    @keydown.space.prevent="begin" @keyup.space.prevent="end" @blur="end"
  >
    <Icon :path="microphonePath" />{{ isListening ? "Listening" : isOpening ? "Opening …" : "Hold to talk" }}
  </button>
</template>

<style scoped>
.hold {
  touch-action: none;
  user-select: none;
}

.listening,
.listening:hover:enabled {
  background: color-mix(in srgb, var(--f1-bad) 25%, var(--f1-raised));
  box-shadow:
    0 0 calc(var(--f1-step) * 8 * var(--loudness)) calc(var(--f1-step) * 2 * var(--loudness)) var(--f1-bad),
    inset 0 0 0 1px color-mix(in srgb, var(--f1-bad) calc(100% * var(--loudness)), transparent);
  color: var(--f1-text);
  transition: box-shadow 0.08s linear;
}
</style>

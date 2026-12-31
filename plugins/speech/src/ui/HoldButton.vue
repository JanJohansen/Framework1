<script setup lang="ts">
/** A button that does something for as long as it is held, with the mouse, a finger, or the space bar. */
import { onBeforeUnmount } from "vue";
import { Icon } from "@f1/sdk/vue";
import { microphonePath } from "./drawings.ts";

const { isOpening, isListening, disabled } = defineProps<{ /** Held, but the microphone is not open yet. */ isOpening: boolean; isListening: boolean; disabled?: boolean }>();
const emit = defineEmits<{ begin: []; end: [] }>();
let isHeld = false;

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
    type="button" class="with-icon hold" :class="{ listening: isListening }" :disabled="disabled" :aria-pressed="isOpening || isListening"
    @pointerdown="press" @pointerup="end" @pointercancel="end" @lostpointercapture="end" @contextmenu.prevent
    @keydown.space.prevent="begin" @keyup.space.prevent="end" @blur="end"
  >
    <Icon :path="microphonePath" />{{ isListening ? "Listening" : isOpening ? "Wait …" : "Hold to talk" }}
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
  color: var(--f1-text);
}
</style>

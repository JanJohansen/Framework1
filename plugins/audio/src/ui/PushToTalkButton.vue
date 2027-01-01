<script setup lang="ts">
/** What `PushToTalkButton` of the SDK shows: a button that does something for as long as it is held, with the mouse, a finger, or the space bar. */
import { computed, onBeforeUnmount } from "vue";
import { Icon, ProgressText } from "@f1/sdk/vue";
import { microphonePath } from "./drawings.ts";

const { isOpening = false, isTalking = false, loudness = 0, isDisabled = false } = defineProps<{ isOpening?: boolean; isTalking?: boolean; loudness?: number; isDisabled?: boolean }>();
const emit = defineEmits<{ begin: []; end: [] }>();
let isHeld = false;
/** The space bar is let go of without the button noticing it when something else has the focus. A pointer is not, and a drawing takes the focus while the button in it is held. */
let isByKey = false;
/** A quiet room is above 0 too, and does not glow. */
const glow = computed(() => (isTalking ? Math.max(0, Math.min(1, (loudness - 0.25) / 0.5)) : 0));

function begin() {
  if (isHeld || isDisabled) return;
  isHeld = true;
  emit("begin");
}
function end() {
  if (!isHeld) return;
  isHeld = isByKey = false;
  emit("end");
}
function pressKey() {
  if (!isHeld) isByKey = true;
  begin();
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
    type="button" class="with-icon hold" :class="{ talking: isTalking }" :style="{ '--loudness': glow.toFixed(2) }" :disabled="isDisabled" :aria-pressed="isOpening || isTalking"
    @pointerdown="press" @pointerup="end" @pointercancel="end" @lostpointercapture="end" @contextmenu.prevent
    @keydown.space.prevent="pressKey" @keyup.space.prevent="end" @blur="isByKey && end()"
  >
    <Icon :path="microphonePath" /><ProgressText v-if="isOpening && !isTalking" text="Opening" /><template v-else>{{ isTalking ? "Talking" : "Push to talk" }}</template>
  </button>
</template>

<style scoped>
.hold {
  touch-action: none;
  user-select: none;
}

.talking,
.talking:hover:enabled {
  background: color-mix(in srgb, var(--f1-bad) 25%, var(--f1-raised));
  box-shadow:
    0 0 calc(var(--f1-step) * 8 * var(--loudness)) calc(var(--f1-step) * 2 * var(--loudness)) var(--f1-bad),
    inset 0 0 0 1px color-mix(in srgb, var(--f1-bad) calc(100% * var(--loudness)), transparent);
  color: var(--f1-text);
  transition: box-shadow 0.08s linear;
}
</style>

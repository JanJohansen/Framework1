<script setup lang="ts">
/**
 * The edge between a panel and the content of the view. The user drags it, or moves it with the arrow keys. A double click gives the usual size, and
 * Enter collapses the panel, as dragging it nearly to the end does.
 */
import { usualSize, type Side } from "./panels.ts";

const { side } = defineProps<{ side: Side }>();
const size = defineModel<number>({ required: true });
const emit = defineEmits<{ collapse: [] }>();

/** In pixels. */
const smallest = 160;
const step = 20;
const largest = () => Math.round(innerWidth / 2);
const withinLimits = (wanted: number) => Math.round(Math.min(Math.max(wanted, smallest), largest()));
/** The right panel becomes wider when its edge is moved to the left. */
const direction = side === "left" ? 1 : -1;

function drag(down: PointerEvent) {
  const edge = down.currentTarget as HTMLElement;
  const before = size.value;
  // The mouse can then leave the edge without letting go of it.
  edge.setPointerCapture(down.pointerId);
  const ending = new AbortController();
  edge.addEventListener("lostpointercapture", () => ending.abort(), { signal: ending.signal });
  edge.addEventListener(
    "pointermove",
    ({ clientX }) => {
      const wanted = before + (clientX - down.clientX) * direction;
      size.value = withinLimits(wanted);
      if (wanted >= smallest / 2) return;
      ending.abort();
      // So that it is as wide as before when it is opened again.
      size.value = before;
      emit("collapse");
    },
    { signal: ending.signal },
  );
}

const move = (steps: number) => (size.value = withinLimits(size.value + steps * step * direction));
</script>

<template>
  <div
    class="edge"
    role="separator"
    tabindex="0"
    aria-orientation="vertical"
    :aria-label="`Width of the ${side} panel`"
    :aria-valuenow="size"
    :aria-valuemin="smallest"
    :aria-valuemax="largest()"
    @pointerdown.left.prevent="drag"
    @dblclick="size = usualSize[side]"
    @keydown.left.prevent="move(-1)"
    @keydown.right.prevent="move(1)"
    @keydown.enter.prevent="emit('collapse')"
  />
</template>

<style scoped>
/* Wider than it looks, so that it is easy to hit. */
.edge {
  background: linear-gradient(var(--f1-line)) center / 1px 100% no-repeat;
  cursor: col-resize;
  flex: none;
  margin: 0 -4px;
  touch-action: none;
  width: 9px;
  /* Above the button that hides the panel, which begins at the edge, so that the edge can be dragged there too. */
  z-index: 3;
}

.edge:hover,
.edge:focus-visible {
  background-image: linear-gradient(var(--f1-accent));
  background-size: 3px 100%;
  outline: none;
}
</style>

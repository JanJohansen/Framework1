<script setup lang="ts">
// The border between a panel and the content. Drag it, use the arrow keys, or double-click for the usual size.
const { side, usual } = defineProps<{ side: "left" | "right"; usual: number }>();
const size = defineModel<number>({ required: true });
const emit = defineEmits<{ collapse: [] }>();
const smallest = 160;
const limit = (wanted: number) => Math.min(Math.max(wanted, smallest), innerWidth * 0.5);

function drag(down: PointerEvent) {
  const handle = down.currentTarget as HTMLElement;
  const before = size.value;
  handle.setPointerCapture(down.pointerId);
  const move = ({ clientX }: PointerEvent) => {
    const wanted = before + (clientX - down.clientX) * (side === "left" ? 1 : -1);
    size.value = limit(wanted);
    if (wanted < smallest / 2) { stop(); size.value = before; emit("collapse"); }
  };
  const stop = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("lostpointercapture", stop); };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("lostpointercapture", stop);
}
const step = (direction: number) => (size.value = limit(size.value + 20 * direction * (side === "left" ? 1 : -1)));
</script>

<template>
  <div class="splitter" role="separator" aria-orientation="vertical" :aria-label="`Width of the ${side} panel`" :aria-valuenow="Math.round(size)" tabindex="0"
    @pointerdown.prevent="drag" @dblclick="size = usual" @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)" @keydown.enter="emit('collapse')" />
</template>

<style scoped>
.splitter { cursor: col-resize; flex: none; margin: 0 -3px; touch-action: none; width: 7px; z-index: 2; }
.splitter:hover, .splitter:focus-visible { background: var(--f1-accent); opacity: 0.6; outline: none; }
</style>

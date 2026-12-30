<script setup lang="ts">
/** The buttons in the corner of a drawing to zoom out, go back to 100 %, zoom in and show all. What an editor adds is beside them. */
import { zoomStep, type DrawingView } from "@f1/sdk/vue";

const { view } = defineProps<{ view: DrawingView }>();
</script>

<template>
  <div class="corner">
    <slot />
    <div class="box" role="group" aria-label="Zoom">
      <button type="button" class="quiet" title="Zoom out (−)" aria-label="Zoom out" @click="view.zoomBy(1 / zoomStep)">−</button>
      <button type="button" class="quiet percent" title="Back to 100 % (0)" aria-label="Back to 100 %" @click="view.zoomTo(1)">{{ Math.round(view.camera.value.zoom * 100) }} %</button>
      <button type="button" class="quiet" title="Zoom in (+)" aria-label="Zoom in" @click="view.zoomBy(zoomStep)">+</button>
      <button type="button" class="quiet" title="Show all (F)" aria-label="Show all" @click="view.showAll()">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z" /></svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.corner {
  bottom: 0.75rem;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
  justify-content: flex-end;
  /* Between them, the drawing can be used. */
  pointer-events: none;
  position: absolute;
  right: 0.75rem;
}

.box {
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-radius);
  display: flex;
  pointer-events: auto;
}

button {
  align-items: center;
  display: flex;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0 calc(var(--f1-step) * 1.5);
}

.percent {
  font-variant-numeric: tabular-nums;
  min-width: 3.9rem;
}
</style>

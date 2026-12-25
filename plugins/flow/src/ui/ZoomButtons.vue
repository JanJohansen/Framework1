<script setup lang="ts">
/** The buttons in the corner of the drawing: zoom out, back to 100 %, zoom in, and show all. */
import { zoomStep } from "./geometry.ts";
import type { Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();
</script>

<template>
  <div class="zoom" role="group" aria-label="Zoom">
    <button type="button" class="quiet" title="Zoom out (−)" aria-label="Zoom out" @click="editor.zoomBy(1 / zoomStep)">−</button>
    <button type="button" class="quiet percent" title="Back to 100 % (0)" aria-label="Back to 100 %" @click="editor.zoomTo(1)">{{ Math.round(editor.camera.value.zoom * 100) }} %</button>
    <button type="button" class="quiet" title="Zoom in (+)" aria-label="Zoom in" @click="editor.zoomBy(zoomStep)">+</button>
    <button type="button" class="quiet" title="Show all (F)" aria-label="Show all" @click="editor.showAll()">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z" /></svg>
    </button>
  </div>
</template>

<style scoped>
.zoom {
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-radius);
  bottom: 0.75rem;
  display: flex;
  position: absolute;
  right: 0.75rem;
}

button {
  align-items: center;
  display: flex;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0 0.4rem;
}

.percent {
  font-variant-numeric: tabular-nums;
  min-width: 3.9rem;
}
</style>

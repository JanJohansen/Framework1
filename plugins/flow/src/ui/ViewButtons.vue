<script setup lang="ts">
/** What decides how the drawing is seen, in its corner: whether ports without a link are hidden on all nodes, and the buttons to zoom out, go back to 100 %, zoom in and show all. */
import { zoomStep } from "./geometry.ts";
import type { Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();
</script>

<template>
  <div class="corner">
    <label class="box" title="Hides every port without a link, on all nodes. Turned off, each node shows what has been chosen for it"><input type="checkbox" :checked="editor.hidesUnlinked.value" :disabled="!editor.canEdit.value" @change="(event) => editor.hideAllUnlinked((event.target as HTMLInputElement).checked)" /> Hide unlinked ports</label>
    <div class="box" role="group" aria-label="Zoom">
      <button type="button" class="quiet" title="Zoom out (−)" aria-label="Zoom out" @click="editor.zoomBy(1 / zoomStep)">−</button>
      <button type="button" class="quiet percent" title="Back to 100 % (0)" aria-label="Back to 100 %" @click="editor.zoomTo(1)">{{ Math.round(editor.camera.value.zoom * 100) }} %</button>
      <button type="button" class="quiet" title="Zoom in (+)" aria-label="Zoom in" @click="editor.zoomBy(zoomStep)">+</button>
      <button type="button" class="quiet" title="Show all (F)" aria-label="Show all" @click="editor.showAll()">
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
  gap: 0.5rem;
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

label {
  align-items: center;
  cursor: pointer;
  font-size: 0.85rem;
  gap: 0.5rem;
  min-height: var(--f1-control);
  padding: 0 0.7rem;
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

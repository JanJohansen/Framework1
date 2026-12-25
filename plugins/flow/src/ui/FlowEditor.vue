<script setup lang="ts">
/** One flow on the page: what can be added on the left, the drawing in the middle, and what is selected on the right. */
import { computed } from "vue";
import { ViewTemplate } from "@f1/sdk/vue";
import FlowCanvas from "./FlowCanvas.vue";
import NodePalette from "./NodePalette.vue";
import SelectionDetails from "./SelectionDetails.vue";
import { useEditor } from "./use-editor.ts";
import ZoomButtons from "./ZoomButtons.vue";

const { flowId } = defineProps<{ flowId: string }>();
const emit = defineEmits<{ close: [] }>();
const editor = useEditor(flowId);
const { isLoaded, exists, mayEdit, canEdit, hasDraft, isDeployed, isUnsaved, isBusy, notice, steps } = editor;

/** Done here and not in the panel, which is gone as soon as the flow is. */
async function remove() {
  if (await editor.remove()) emit("close");
}

const title = computed(() => (exists.value ? editor.name.value : "Flows"));
const status = computed(() => (isUnsaved.value ? "Saving …" : hasDraft.value ? "Not deployed" : isDeployed.value ? "Deployed" : ""));
</script>

<template>
  <ViewTemplate :title="title" left-title="Add" right-title="Properties" edge-to-edge>
    <template #toolbar>
      <button type="button" class="quiet" @click="emit('close')">All flows</button>
      <template v-if="exists && mayEdit">
        <span class="status" :class="{ waiting: hasDraft }" role="status">{{ status }}</span>
        <button type="button" class="quiet icon" title="Undo (Ctrl+Z)" aria-label="Undo" :disabled="!canEdit || !steps.canUndo" @click="editor.undo()">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" /></svg>
        </button>
        <button type="button" class="quiet icon" title="Redo (Ctrl+Y)" aria-label="Redo" :disabled="!canEdit || !steps.canRedo" @click="editor.redo()">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3" /></svg>
        </button>
        <button type="button" title="Go back to what runs" :disabled="!canEdit || !hasDraft || !isDeployed || isBusy" @click="editor.discard()">Discard</button>
        <button type="button" class="primary" title="Let what is drawn run" :disabled="!canEdit || !hasDraft || isBusy" @click="editor.deploy()">Deploy</button>
      </template>
    </template>
    <template v-if="exists && mayEdit" #left><NodePalette :editor="editor" /></template>
    <p v-if="!isLoaded" class="message">Loading …</p>
    <p v-else-if="!exists" class="message">There is no flow at this address. It may have been removed.</p>
    <div v-else class="middle">
      <FlowCanvas :editor="editor" />
      <ZoomButtons :editor="editor" />
      <p v-if="notice" class="notice" role="alert">{{ notice }} <button type="button" class="quiet" aria-label="Close the message" @click="notice = ''">✕</button></p>
    </div>
    <template v-if="exists" #right><SelectionDetails :editor="editor" @remove="remove" /></template>
  </ViewTemplate>
</template>

<style scoped>
.middle {
  height: 100%;
  position: relative;
}

.message {
  margin: 1rem;
}

.status {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  white-space: nowrap;
}

.waiting {
  color: var(--f1-warning);
}

.icon {
  align-items: center;
  display: flex;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0;
}

.notice {
  align-items: center;
  background: var(--f1-card);
  border: 1px solid var(--f1-warning);
  border-radius: var(--f1-radius);
  display: flex;
  gap: 0.5rem;
  left: 0.75rem;
  margin: 0;
  max-width: calc(100% - 1.5rem);
  padding: 0.25rem 0.25rem 0.25rem 0.75rem;
  position: absolute;
  top: 0.75rem;
}
</style>

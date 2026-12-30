<script setup lang="ts">
/** The drawing of a flow: its nodes and links in the drawing area of the common look, and beside the zoom whether ports without a link are hidden on all nodes. */
import { computed } from "vue";
import { DrawingArea, type DrawingLine, type LineStyle } from "@f1/sdk/vue";
import FlowNode from "./FlowNode.vue";
import type { PortType } from "./node-view.ts";
import type { Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();

/** A solid line for a state, a dashed one for an event and a thick one for a stream, in the colour of the output. */
const lineStyles: Partial<Record<PortType, LineStyle>> = { event: "dashed", stream: "thick" };
const lines = computed(() =>
  editor.drawing.value.links.map((link): DrawingLine => {
    const portType = editor.portTypeOf(link);
    const { carried, problem } = editor.linkState(link);
    return { id: link.id, from: link.from, to: link.to, colour: `var(--f1-${portType})`, style: lineStyles[portType] ?? "solid", ...(carried && { carriedAt: carried.ts }), ...(problem !== undefined && { problem }) };
  }),
);
const nodes = computed(() => new Map(editor.drawing.value.nodes.map((node) => [node.id, node])));
const emptyText = computed(() => (editor.canEdit.value ? "Choose something under Blocks or Objects on the left, or drag it here" : "There is nothing in this flow yet"));
</script>

<template>
  <DrawingArea label="Drawing of the flow" :view="editor.area" :lines="lines" :selected="editor.selection.value" :can-edit="editor.canEdit.value" :actions="editor.actions" :empty-text="emptyText" @update:selected="editor.select">
    <template #node="{ id }"><FlowNode v-if="nodes.has(id)" :node="nodes.get(id)!" :view="editor.views.value.get(id)!" :editor="editor" /></template>
    <template #corner>
      <label title="Hides every port without a link, on all nodes. Turned off, each node shows what has been chosen for it"><input type="checkbox" :checked="editor.hidesUnlinked.value" :disabled="!editor.canEdit.value" @change="(event) => editor.hideAllUnlinked((event.target as HTMLInputElement).checked)" /> Hide unlinked ports</label>
    </template>
  </DrawingArea>
</template>

<style scoped>
label {
  align-items: center;
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-radius);
  cursor: pointer;
  display: flex;
  font-size: var(--f1-text-normal);
  gap: calc(var(--f1-step) * 2);
  min-height: var(--f1-control);
  padding: 0 calc(var(--f1-step) * 3);
  pointer-events: auto;
}
</style>

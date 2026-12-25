<script setup lang="ts">
/**
 * One node in the drawing: its frame, what is wrong with it, and the edges that change its size. What is inside is the look that a plugin has made for its
 * type, or else the generic one. Moving, selecting, resizing and linking is done by the canvas around it.
 */
import { computed } from "vue";
import { NodeTemplate, type NodeInfo, type NodeSource } from "@f1/flow-sdk";
import type { LiveObject } from "@f1/sdk";
import { provideTemplateInside } from "@f1/sdk/vue";
import { completeSettings } from "../types/block-types.ts";
import { isBlock, objectIdOf, type DrawnNode } from "../types/drawing.ts";
import NodeContent from "./NodeContent.vue";
import { provideNodeFrame } from "./node-frame.ts";
import { portOf, type NodeView, type PortView } from "./node-view.ts";
import { keyOf, type Editor } from "./use-editor.ts";

const { node, view, editor } = defineProps<{ node: DrawnNode; view: NodeView; editor: Editor }>();
const emit = defineEmits<{ /** With the keyboard, where there is no pointer to draw with. */ choosePort: [port: PortView] }>();

provideTemplateInside(NodeTemplate, NodeContent);
provideNodeFrame({
  editor,
  get node() {
    return node;
  },
  get view() {
    return view;
  },
  choosePort: (port) => emit("choosePort", port),
});

const problem = computed(() => editor.problemOf(node));
/** What does not stop the node. */
const warning = computed(() => {
  if (problem.value !== undefined) return undefined;
  const mistake = editor.mistakeOf(node);
  return mistake !== undefined ? `Mistake in the code, which does not stop the flow. ${mistake}` : editor.lookProblemOf(node);
});
const isSelected = computed(() => editor.selection.value.has(node.id));
/** While a link is drawn, a node that it cannot go to steps back as a whole. */
const isAside = computed(() => {
  const reasons = editor.linkingReasons.value;
  return reasons !== undefined && [...view.inputs, ...view.outputs].every(({ address }) => reasons.get(keyOf({ node: node.id, port: address })) !== undefined && (editor.linking.value!.end.node !== node.id || editor.linking.value!.end.port !== address));
});

const look = computed(() => editor.lookOf(node));
const info = computed((): NodeInfo => {
  const type = isBlock(node) ? editor.types.find(node.type) : undefined;
  const object = (isBlock(node) ? editor.madeObject(node.id) : editor.known.live(node.object)) as LiveObject | undefined;
  return { objectId: objectIdOf(editor.flowId, node), ...(object && { object }), name: view.title, settings: isBlock(node) && type ? completeSettings(type, node.settings) : {}, sources: sources.value, isSelected: isSelected.value, canEdit: editor.canEdit.value };
});
/** What is linked to each input. It is found out only when a look asks for it, as a part of `info`. */
const sources = computed(() => {
  const found: Record<string, NodeSource[]> = {};
  const { nodes, links } = editor.drawing.value;
  for (const { from, to } of links) {
    if (to.node !== node.id || !to.port.startsWith("inputs.")) continue;
    const source = nodes.find(({ id }) => id === from.node);
    const sourceView = editor.views.value.get(from.node);
    if (!source || !sourceView) continue;
    const port = portOf(sourceView, from.port);
    (found[to.port.slice("inputs.".length)] ??= []).push({
      address: `${objectIdOf(editor.flowId, source)}:${from.port}`,
      nodeName: sourceView.title,
      label: port?.label ?? from.port,
      ...(port?.valueType !== undefined && { valueType: port.valueType }),
    });
  }
  return found;
});
</script>

<template>
  <div
    class="node"
    :class="{ selected: isSelected, wrong: problem !== undefined, aside: isAside, marked: (problem ?? warning) !== undefined }"
    :style="{ left: `${view.x}px`, top: `${view.y}px`, width: `${view.width}px`, height: `${view.height}px` }"
    :data-node="node.id"
    role="group"
    :aria-label="view.title"
  >
    <!-- Before the ports, whose marks are at the same edge and must be above them. -->
    <template v-if="editor.canEdit.value">
      <span class="edge right" data-resize="width"></span>
      <span class="edge bottom" data-resize="height"></span>
    </template>
    <!-- The canvas lets the buttons in here be pressed. A look can keep the ID of its object, so another object gets a new one. -->
    <div v-if="look" class="look" data-look><component :is="look.component" :key="`${look.key} ${info.objectId}`" :node="info" @failed="(reason: string) => editor.lookFailed(node, look!, reason)" /></div>
    <NodeContent v-else />
    <span v-if="problem" class="problem" role="img" :aria-label="`Problem: ${problem}`" :title="problem">!</span>
    <span v-else-if="warning" class="mistake" role="img" :aria-label="warning" :title="warning">!</span>
    <button v-if="view.hidden > 0 && !editor.isNarrow.value" type="button" class="quiet more" @click="editor.open.add(node.id)">{{ view.hidden }} more</button>
    <span v-else-if="view.hidden > 0" class="more">{{ view.hidden }} more</span>
    <button v-else-if="editor.open.has(node.id) && !view.marksOnly && !editor.isNarrow.value" type="button" class="quiet fewer" aria-label="Show fewer ports" title="Show fewer ports" @click="editor.open.delete(node.id)">−</button>
    <template v-if="editor.canEdit.value">
      <span class="edge corner" data-resize="both" title="Drag to change the size. A double click gives the node its own size" @dblclick="editor.resize(node.id, undefined)"></span>
    </template>
  </div>
</template>

<style scoped>
.look {
  display: contents;
}

.node {
  background: var(--f1-card);
  border-radius: 0.5rem;
  /* Not a border, which would move what is inside away from where the links end. */
  box-shadow: 0 0 0 1px var(--f1-border), 0 2px 8px rgb(0 0 0 / 0.18);
  cursor: default;
  position: absolute;
  transition: opacity 0.12s;
  user-select: none;
}

.selected {
  box-shadow: 0 0 0 2px var(--f1-accent), 0 2px 10px rgb(0 0 0 / 0.25);
}

.wrong:not(.selected) {
  box-shadow: 0 0 0 1.5px var(--f1-bad), 0 2px 8px rgb(0 0 0 / 0.18);
}

.aside {
  opacity: 0.35;
}

.problem,
.mistake {
  background: var(--f1-bad);
  border-radius: 50%;
  color: var(--f1-card);
  flex: none;
  font-size: 0.75rem;
  font-weight: 700;
  height: 1.1rem;
  line-height: 1.1rem;
  text-align: center;
  width: 1.1rem;
}

.mistake {
  background: var(--f1-warning);
}

/* In the corner, where it is also seen when a look has no heading. */
.problem,
.mistake {
  position: absolute;
  right: 0.6rem;
  top: 13px;
}

.more {
  bottom: 4px;
  color: var(--f1-quiet);
  font-size: 0.75rem;
  left: 0;
  line-height: 1;
  margin: auto;
  min-height: 0;
  padding: 0.3rem 0.6rem;
  position: absolute;
  right: 0;
  text-align: center;
  width: fit-content;
}

.fewer {
  bottom: 0;
  color: var(--f1-quiet);
  left: 0;
  line-height: 1;
  margin: auto;
  min-height: 0;
  padding: 0 0.6rem;
  position: absolute;
  right: 0;
  width: fit-content;
}

.edge {
  position: absolute;
}

.right {
  bottom: 10px;
  cursor: ew-resize;
  right: -4px;
  top: 0;
  width: 8px;
}

.bottom {
  bottom: -4px;
  cursor: ns-resize;
  height: 8px;
  left: 0;
  right: 10px;
}

.corner {
  bottom: -4px;
  cursor: nwse-resize;
  height: 16px;
  right: -4px;
  width: 16px;
}

/* Two lines in the corner, only when they are needed. */
.corner::after {
  border: solid var(--f1-quiet);
  border-width: 0 2px 2px 0;
  bottom: 7px;
  content: "";
  height: 6px;
  opacity: 0;
  position: absolute;
  right: 7px;
  width: 6px;
}

.node:hover > .corner::after,
.selected > .corner::after {
  opacity: 1;
}
</style>

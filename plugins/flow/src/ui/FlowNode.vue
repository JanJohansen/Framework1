<script setup lang="ts">
/**
 * What is in the frame of one node: the look that a plugin has made for its type, or else the generic one, and what is wrong with it. The frame, moving, selecting,
 * resizing and linking are those of the drawing area.
 */
import { computed } from "vue";
import { NodeTemplate, type NodeInfo, type NodeSource } from "@f1/flow-sdk";
import type { LiveObject } from "@f1/sdk";
import { provideTemplateInside } from "@f1/sdk/vue";
import { completeSettings } from "../types/block-types.ts";
import { isBlock, objectIdOf, type DrawnNode } from "../types/drawing.ts";
import NodeContent from "./NodeContent.vue";
import { provideNodeFrame } from "./node-frame.ts";
import { moreHeight } from "../types/node-size.ts";
import { portOf, type NodeView } from "./node-view.ts";
import type { Editor } from "./use-editor.ts";

const { node, view, editor } = defineProps<{ node: DrawnNode; view: NodeView; editor: Editor }>();

provideTemplateInside(NodeTemplate, NodeContent);
provideNodeFrame({
  editor,
  get node() {
    return node;
  },
  get view() {
    return view;
  },
  choosePort: (port) => void editor.area.choosePort({ node: node.id, port: port.address }),
});

const problem = computed(() => editor.problemOf(node));
/** What does not stop the node. */
const warning = computed(() => {
  if (problem.value !== undefined) return undefined;
  const mistake = editor.mistakeOf(node);
  return mistake !== undefined ? `Mistake in the code, which does not stop the flow. ${mistake}` : editor.lookProblemOf(node);
});
const isSelected = computed(() => editor.selection.value.has(node.id));
const moreStyle = computed(() => ({ top: `${view.moreTop}px`, height: `${moreHeight}px` }));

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
  <div class="inside" :class="{ marked: (problem ?? warning) !== undefined }">
    <!-- The canvas lets the buttons in here be pressed. A look can keep the ID of its object, so another object gets a new one. -->
    <div v-if="look" class="look" data-look><component :is="look.component" :key="`${look.key} ${info.objectId}`" :node="info" @failed="(reason: string) => editor.lookFailed(node, look!, reason)" /></div>
    <NodeContent v-else />
    <span v-if="problem" class="problem" role="img" :aria-label="`Problem: ${problem}`" :title="problem">!</span>
    <span v-else-if="warning" class="mistake" role="img" :aria-label="warning" :title="warning">!</span>
    <button v-if="view.hidden > 0 && !editor.isNarrow.value" type="button" class="quiet more" data-more :style="moreStyle" @click="editor.open.add(node.id)">{{ view.hidden }} more</button>
    <span v-else-if="view.hidden > 0" class="more" :style="moreStyle">{{ view.hidden }} more</span>
    <button v-else-if="editor.open.has(node.id) && !view.marksOnly && !editor.isNarrow.value" type="button" class="quiet more" :style="moreStyle" aria-label="Show fewer ports" title="Show fewer ports" @click="editor.open.delete(node.id)">−</button>
  </div>
</template>

<style scoped>
.inside,
.look {
  display: contents;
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
  color: var(--f1-quiet);
  font-size: 0.75rem;
  left: 0;
  line-height: 1;
  margin: 0 auto;
  min-height: 0;
  padding: 5px 0.6rem;
  position: absolute;
  right: 0;
  text-align: center;
  width: fit-content;
}
</style>

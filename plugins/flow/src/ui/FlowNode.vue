<script setup lang="ts">
/** One node in the drawing: what it is, its ports with their values, and what is wrong with it. Moving, selecting and linking is done by the canvas around it. */
import { computed } from "vue";
import { isBlock, type DrawnNode } from "../types/drawing.ts";
import NodeIcon from "./NodeIcon.vue";
import { headerHeight, rowHeight, type NodeView, type PortType, type PortView } from "./node-view.ts";
import PortMark from "./PortMark.vue";
import { keyOf, type Editor } from "./use-editor.ts";
import { valueText } from "./value-text.ts";

const { node, view, editor } = defineProps<{ node: DrawnNode; view: NodeView; editor: Editor }>();
const emit = defineEmits<{ /** With the keyboard, where there is no pointer to draw with. */ choosePort: [port: PortView] }>();

const problem = computed(() => editor.problemOf(node));
const mistake = computed(() => (problem.value === undefined ? editor.mistakeOf(node) : undefined));
const isSelected = computed(() => editor.selection.value.has(node.id));
/** The type of the link that fills each port. An event wins where there are several, since a state can be there only once. */
const linkedAs = computed(() => {
  const types = new Map<string, PortType>();
  for (const link of editor.drawing.value.links) {
    for (const end of [link.from, link.to]) if (end.node === node.id) types.set(end.port, editor.portTypeOf(link));
  }
  return types;
});

const reasons = computed(() => editor.linkingReasons.value);
const isBeginning = (port: PortView) => editor.linking.value?.end.node === node.id && editor.linking.value.end.port === port.address;
const isTarget = (port: PortView) => editor.linking.value?.target?.node === node.id && editor.linking.value.target.port === port.address;
const matches = (port: PortView) => reasons.value !== undefined && reasons.value.get(keyOf({ node: node.id, port: port.address })) === undefined;
const isDimmed = (port: PortView) => reasons.value !== undefined && !matches(port) && !isBeginning(port);
/** While a link is drawn, a node that it cannot go to steps back as a whole. */
const isAside = computed(() => reasons.value !== undefined && [...view.inputs, ...view.outputs].every(isDimmed));
/** A default value has a sign in front, so that it is not taken for something that comes from somewhere. */
const textOf = (port: PortView) => (port.defaultValue !== undefined ? `= ${valueText(port.defaultValue, port.valueType)}` : valueText(editor.valueAt(node, port.address), port.valueType));
const describe = (port: PortView) => `${port.label}, ${port.portType} ${port.portType === "call" ? "" : port.side}`.trim();
</script>

<template>
  <div
    class="node"
    :class="{ selected: isSelected, wrong: problem !== undefined, aside: isAside }"
    :style="{ left: `${view.x}px`, top: `${view.y}px`, width: `${view.width}px`, height: `${view.height}px` }"
    :data-node="node.id"
    role="group"
    :aria-label="view.title"
  >
    <div class="head" :style="{ height: `${headerHeight}px` }">
      <NodeIcon class="icon" :type="isBlock(node) ? node.type : undefined" />
      <div class="names">
        <strong>{{ view.title }}</strong>
        <small v-if="view.subtitle">{{ view.subtitle }}</small>
      </div>
      <span v-if="problem" class="problem" role="img" :aria-label="`Problem: ${problem}`" :title="problem">!</span>
      <span v-else-if="mistake" class="mistake" role="img" :aria-label="`Mistake in the code: ${mistake}`" :title="`Mistake in the code, which does not stop the flow. ${mistake}`">!</span>
    </div>
    <template v-for="(ports, side) in { input: view.inputs, output: view.outputs }" :key="side">
      <div
        v-for="(port, row) in ports"
        :key="port.address"
        class="row"
        :class="[side, { dimmed: isDimmed(port), alone: view.inputs.length === 0 || view.outputs.length === 0 }]"
        :style="{ top: `${headerHeight + row * rowHeight}px`, height: `${rowHeight}px` }"
        :title="port.description"
      >
        <component
          :is="editor.canEdit.value ? 'button' : 'span'"
          class="port"
          :class="{ matching: matches(port), target: isTarget(port), beginning: isBeginning(port) }"
          :type="editor.canEdit.value ? 'button' : undefined"
          :data-port="port.address"
          :aria-label="describe(port)"
          @click="(event: MouseEvent) => event.detail === 0 && emit('choosePort', port)"
        >
          <PortMark :port-type="port.portType" :side="port.side" :linked-as="linkedAs.get(port.address)" />
        </component>
        <span class="label">{{ port.label }}</span>
        <span class="value" :title="textOf(port)">{{ textOf(port) }}</span>
      </div>
    </template>
    <button v-if="view.hidden > 0 && !editor.isNarrow.value" type="button" class="quiet more" @click="editor.open.add(node.id)">{{ view.hidden }} more</button>
    <span v-else-if="view.hidden > 0" class="more">{{ view.hidden }} more</span>
    <button v-else-if="editor.open.has(node.id) && !editor.isNarrow.value" type="button" class="quiet fewer" aria-label="Show fewer ports" title="Show fewer ports" @click="editor.open.delete(node.id)">−</button>
  </div>
</template>

<style scoped>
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

.head {
  align-items: center;
  background: var(--f1-raised);
  border-radius: 0.5rem 0.5rem 0 0;
  box-sizing: border-box;
  display: flex;
  gap: 0.5rem;
  padding: 0 0.6rem;
}

.icon {
  color: var(--f1-accent);
  flex: none;
}

.names {
  display: grid;
  flex: 1;
  line-height: 1.2;
  min-width: 0;
}

.names > * {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

strong {
  font-size: 0.85rem;
  font-weight: 600;
}

small {
  color: var(--f1-quiet);
  font-size: 0.72rem;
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

.row {
  align-items: center;
  display: flex;
  font-size: 0.78rem;
  gap: 0.4rem;
  position: absolute;
  transition: opacity 0.12s;
  width: 50%;
}

.alone {
  width: 100%;
}

.input {
  left: 0;
  padding-left: 1rem;
}

.output {
  flex-direction: row-reverse;
  padding-right: 1rem;
  right: 0;
}

.row {
  box-sizing: border-box;
}

.label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.value {
  color: var(--f1-quiet);
  flex: none;
  font-variant-numeric: tabular-nums;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dimmed {
  opacity: 0.3;
}

/* The middle of it is at the edge of the node, where the link ends. */
.port {
  background: none;
  border: none;
  display: grid;
  height: 26px;
  min-height: 0;
  padding: 0;
  place-items: center;
  position: absolute;
  top: 0;
  width: 26px;
}

.input .port {
  left: -13px;
}

.output .port {
  right: -13px;
}

button.port {
  cursor: crosshair;
}

.port svg {
  transition: scale 0.12s;
}

button.port:hover svg,
.beginning svg {
  scale: 1.2;
}

.matching svg {
  filter: drop-shadow(0 0 4px var(--f1-accent));
  scale: 1.2;
}

.target svg {
  filter: drop-shadow(0 0 7px var(--f1-accent));
  scale: 1.5;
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
</style>

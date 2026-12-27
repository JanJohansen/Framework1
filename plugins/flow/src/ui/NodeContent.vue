<script setup lang="ts">
/**
 * What is inside the frame of a node: the heading, the ports with their values, and the body. This is what `NodeTemplate` shows, and a plugin can fill any of
 * its slots. Without slots, it is the generic look. What the slots do to the size of the node and the places of the ports is told to the editor, since the
 * links end there.
 */
import { computed, onBeforeUnmount, onMounted, onUpdated, useSlots } from "vue";
import type { NodePort } from "@f1/flow-sdk";
import { valueText } from "@f1/sdk";
import { isFilled, TemplateSlot } from "@f1/sdk/vue";
import { isBlock } from "../types/drawing.ts";
import NodeIcon from "./NodeIcon.vue";
import { useNodeFrame } from "./node-frame.ts";
import { headerHeight, rowHeight } from "../types/node-size.ts";
import { type PortType, type PortView } from "./node-view.ts";
import PortMark from "./PortMark.vue";
import { keyOf } from "./use-editor.ts";

const { minWidth = 0, minHeight = 0, marksOnly = false } = defineProps<{ minWidth?: number; minHeight?: number; marksOnly?: boolean }>();
const slots = useSlots();
const frame = useNodeFrame();
const { editor } = frame;
const node = computed(() => frame.node);
const view = computed(() => frame.view);

/** The type of the link that fills each port. An event wins where there are several, since a state can be there only once. */
const linkedAs = computed(() => {
  const types = new Map<string, PortType>();
  for (const link of editor.drawing.value.links) {
    for (const end of [link.from, link.to]) if (end.node === node.value.id) types.set(end.port, editor.portTypeOf(link));
  }
  return types;
});

const reasons = computed(() => editor.linkingReasons.value);
const isBeginning = (port: PortView) => editor.linking.value?.end.node === node.value.id && editor.linking.value.end.port === port.address;
const isTarget = (port: PortView) => editor.linking.value?.target?.node === node.value.id && editor.linking.value.target.port === port.address;
const matches = (port: PortView) => reasons.value !== undefined && reasons.value.get(keyOf({ node: node.value.id, port: port.address })) === undefined;
const isDimmed = (port: PortView) => reasons.value !== undefined && !matches(port) && !isBeginning(port);
/** A default value has a sign in front, so that it is not taken for something that comes from somewhere. */
const textOf = (port: PortView) => (port.defaultValue !== undefined ? `= ${valueText(port.defaultValue, port.valueType)}` : valueText(editor.valueAt(node.value, port.address), port.valueType));
const describe = (port: PortView) => `${port.label}, ${port.portType} ${port.portType === "call" ? "" : port.side}`.trim();

// The slots of the ports are named as in the Explorer: `input:on` is for the port `inputs.on`.
const slotOf = ({ address }: PortView) => slots[address.replace("s.", ":") as `input:${string}`];
function infoOf(port: PortView): NodePort {
  const [part, name] = port.address.split(".") as [string, string];
  const value = editor.valueAt(node.value, port.address);
  return { role: part.slice(0, -1) as NodePort["role"], name, label: port.label, ...(port.description !== undefined && { description: port.description }), ...(value !== undefined && { value }) };
}
const groups = computed(() => {
  const partsOf = (ports: readonly PortView[], part: string) => ({ part: part as "inputs" | "calls" | "outputs", rows: ports.map((port, row) => ({ port, row })).filter(({ port }) => port.address.startsWith(`${part}.`)) });
  return [partsOf(view.value.inputs, "inputs"), partsOf(view.value.inputs, "calls"), partsOf(view.value.outputs, "outputs")].filter(({ rows }) => rows.length > 0);
});
const space = computed(() => ({ width: view.value.width, height: view.value.bodyHeight }));
const placeOfRow = (port: PortView, row: number) => {
  const { height, marksOnly, portsTop, inputs, outputs } = view.value;
  const distance = marksOnly ? (height - portsTop) / (port.side === "input" ? inputs : outputs).length : rowHeight;
  return { top: `${portsTop + (row + 0.5) * distance - rowHeight / 2}px`, height: `${rowHeight}px` };
};

/** Slots are functions and nothing that Vue follows, so they are looked at each time that this is drawn. */
function tellLayout() {
  const isRemoved = (name: string, data: object = {}) => slots[name as "body"] !== undefined && !isFilled(slots[name as "body"], data);
  const isWhole = slots.node !== undefined;
  const ofPorts = Object.keys(slots).filter((name) => /^(input|call|output):/.test(name));
  const portNamed = (name: string): NodePort => {
    const [role, port] = [name.slice(0, name.indexOf(":")) as NodePort["role"], name.slice(name.indexOf(":") + 1)];
    const known = [...view.value.inputs, ...view.value.outputs].find(({ address }) => address === `${role}s.${port}`);
    return known ? infoOf(known) : { role, name: port, label: port };
  };
  editor.setLayout(node.value.id, {
    hasHeading: !isWhole && !isRemoved("heading"),
    marksOnly: marksOnly || isWhole,
    hasBody: slots.body !== undefined,
    removed: [
      ...["inputs", "calls", "outputs"].filter((name) => isRemoved(name)),
      ...ofPorts.filter((name) => isRemoved(name, { port: portNamed(name) })).map((name) => name.replace(":", "s.")),
    ],
    minWidth,
    minHeight,
  });
}
onMounted(tellLayout);
onUpdated(tellLayout);
onBeforeUnmount(() => editor.setLayout(node.value.id, undefined));
</script>

<template>
  <div v-if="$slots.node" class="whole"><TemplateSlot :content="$slots.node" :data="{ width: view.width, height: view.height }" /></div>
  <template v-else>
    <TemplateSlot as="div" class="head" :style="{ height: `${headerHeight}px` }" :content="$slots.heading">
      <TemplateSlot :content="$slots.icon"><NodeIcon class="icon" :type="isBlock(node) ? node.type : undefined" /></TemplateSlot>
      <TemplateSlot as="div" class="names" :content="$slots.title">
        <strong>{{ view.title }}</strong>
        <small v-if="view.subtitle">{{ view.subtitle }}</small>
      </TemplateSlot>
    </TemplateSlot>
    <div v-if="$slots.body" class="body" :style="{ top: `${view.bodyTop}px`, height: `${view.bodyHeight}px` }"><TemplateSlot :content="$slots.body" :data="space" /></div>
  </template>
  <template v-for="{ part, rows } in groups" :key="part">
    <div v-for="{ port, row } in rows" :key="port.address" class="row" :class="[port.side, { dimmed: isDimmed(port), alone: view.inputs.length === 0 || view.outputs.length === 0, mark: view.marksOnly }]" :style="placeOfRow(port, row)" :title="port.description">
      <component
        :is="editor.canEdit.value ? 'button' : 'span'"
        class="port"
        :class="{ matching: matches(port), target: isTarget(port), beginning: isBeginning(port) }"
        :type="editor.canEdit.value ? 'button' : undefined"
        :data-port="port.address"
        :aria-label="describe(port)"
        :title="view.marksOnly ? port.label : undefined"
        @click="(event: MouseEvent) => event.detail === 0 && frame.choosePort(port)"
      >
        <PortMark :port-type="port.portType" :side="port.side" :linked-as="linkedAs.get(port.address)" />
      </component>
      <TemplateSlot v-if="!view.marksOnly && !isFilled($slots[part])" :content="slotOf(port)" :data="{ port: infoOf(port) }">
        <span class="label">{{ port.label }}</span>
        <span class="value" :title="textOf(port)">{{ textOf(port) }}</span>
      </TemplateSlot>
    </div>
    <div v-if="!view.marksOnly && isFilled($slots[part])" class="group" :class="rows[0]!.port.side" :style="{ top: `${view.portsTop + rows[0]!.row * rowHeight}px`, height: `${rows.length * rowHeight}px`, width: view.inputs.length === 0 || view.outputs.length === 0 ? '100%' : '50%' }"><TemplateSlot :content="$slots[part]" /></div>
  </template>
</template>

<style scoped>
.whole {
  border-radius: inherit;
  inset: 0;
  overflow: hidden;
  position: absolute;
}

.body {
  border-radius: 0 0 0.5rem 0.5rem;
  left: 0;
  overflow: hidden;
  position: absolute;
  right: 0;
}

.group {
  box-sizing: border-box;
  overflow: hidden;
  position: absolute;
}

/* Only as wide as its mark, so that it covers nothing of what is between the edges. */
.row.mark {
  padding: 0;
  width: 0;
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

/* The mark that something is wrong is in the corner. */
.marked .head {
  padding-right: 2.1rem;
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
  /* Its row can be narrower than the mark. */
  max-width: none;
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
</style>

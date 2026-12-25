<script setup lang="ts">
/**
 * The ports of a node with their values, under Inputs, Calls and Outputs. With the slot `choice`, each port has something in front that the user can
 * choose, and is its label.
 */
import { computed } from "vue";
import type { DrawnNode } from "../types/drawing.ts";
import type { PortView } from "./node-view.ts";
import PortMark from "./PortMark.vue";
import type { Editor } from "./use-editor.ts";
import { valueText } from "./value-text.ts";

const { node, ports, editor } = defineProps<{ node: DrawnNode; ports: readonly PortView[]; editor: Editor; /** Whether the descriptions are on the page, and not only shown when a port is pointed at. */ isDescribed?: boolean }>();
defineSlots<{ choice?(given: { port: PortView }): unknown }>();

const groups = computed(() =>
  Object.entries({ Inputs: "inputs.", Calls: "calls.", Outputs: "outputs." })
    .map(([title, part]) => ({ title, ports: ports.filter(({ address }) => address.startsWith(part)) }))
    .filter((group) => group.ports.length > 0),
);
const textOf = (port: PortView) => valueText(editor.valueAt(node, port.address), port.valueType);
</script>

<template>
  <section v-for="group in groups" :key="group.title" :aria-label="group.title">
    <h2>{{ group.title }}</h2>
    <component :is="$slots.choice ? 'label' : 'div'" v-for="port in group.ports" :key="port.address" class="port" :title="port.description">
      <slot name="choice" :port="port" />
      <PortMark class="mark" :port-type="port.portType" :side="port.side" />
      <span class="name">{{ port.label }}<small v-if="isDescribed && port.description">{{ port.description }}</small></span>
      <span class="value" :title="textOf(port)">{{ textOf(port) }}</span>
    </component>
  </section>
</template>

<style scoped>
h2 {
  margin-top: 0.4rem;
}

.port {
  align-items: center;
  display: flex;
  font-size: 0.85rem;
  gap: 0.5rem;
  min-height: 1.75rem;
}

.mark {
  flex: none;
  height: 20px;
  width: 20px;
}

.name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  display: block;
  font-size: 0.78rem;
}

.value {
  color: var(--f1-quiet);
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

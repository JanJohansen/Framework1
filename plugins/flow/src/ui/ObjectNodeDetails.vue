<script setup lang="ts">
/** The ports of an object that exists without the flow, and which of them its node shows. */
import { computed } from "vue";
import type { Described } from "@f1/sdk";
import type { ObjectNode } from "../types/drawing.ts";
import { portsOf, viewOf, type PortView } from "./node-view.ts";
import PortMark from "./PortMark.vue";
import type { Editor } from "./use-editor.ts";
import { valueText } from "./value-text.ts";

const { node, editor } = defineProps<{ node: ObjectNode; editor: Editor }>();
const known = computed(() => editor.known.get(node.object));
const groups = computed(() => {
  const ports = portsOf(known.value?.described ?? ({} as Described));
  const inPart = (part: string) => ports.filter(({ address }) => address.startsWith(`${part}.`));
  return [{ title: "Inputs", ports: inPart("inputs") }, { title: "Calls", ports: inPart("calls") }, { title: "Outputs", ports: inPart("outputs") }].filter(({ ports }) => ports.length > 0);
});
/** Those that are shown whatever the user chooses. */
const always = computed(() => {
  const { inputs, outputs } = viewOf({ ...node, shown: [] }, editor.drawing.value, known.value, false);
  return new Set([...inputs, ...outputs].map(({ address }) => address));
});
const textOf = (port: PortView) => valueText(editor.valueAt(node, port.address), port.valueType);

function choose(address: string, isShown: boolean) {
  editor.changeNode(node.id, (now) => {
    const { shown = [], ...rest } = now as ObjectNode;
    const chosen = isShown ? [...shown, address] : shown.filter((each) => each !== address);
    return { ...rest, ...(chosen.length > 0 && { shown: chosen }) };
  });
}
</script>

<template>
  <p v-if="groups.length > 0" class="hint">Choose which ports the node shows. Those of its main functions and those with a link are always there.</p>
  <section v-for="{ title, ports } in groups" :key="title" :aria-label="title">
    <h2>{{ title }}</h2>
    <label v-for="port in ports" :key="port.address" :title="port.description">
      <input type="checkbox" :disabled="!editor.canEdit.value || always.has(port.address)" :checked="always.has(port.address) || node.shown?.includes(port.address)" @change="(event) => choose(port.address, (event.target as HTMLInputElement).checked)" />
      <PortMark class="mark" :port-type="port.portType" :side="port.side" />
      <span class="name">{{ port.label }}</span>
      <span class="value">{{ textOf(port) }}</span>
    </label>
  </section>
</template>

<style scoped>
.hint {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0;
}

h2 {
  margin-top: 0.4rem;
}

label {
  align-items: center;
  display: flex;
  font-size: 0.85rem;
  gap: 0.5rem;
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

.value {
  color: var(--f1-quiet);
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

<script setup lang="ts">
/** The ports of an object that exists without the flow, and which of them its node shows. */
import { computed } from "vue";
import type { ObjectNode } from "../types/drawing.ts";
import { portsOf, viewOf } from "./node-view.ts";
import NodePorts from "./NodePorts.vue";
import type { Editor } from "./use-editor.ts";

const { node, editor } = defineProps<{ node: ObjectNode; editor: Editor }>();
const known = computed(() => editor.known.get(node.object));
const ports = computed(() => portsOf(known.value?.described ?? {}));
/** Those that are shown whatever the user chooses. */
const always = computed(() => {
  const { inputs, outputs } = viewOf({ ...node, shown: [] }, editor.drawing.value, known.value, false);
  return new Set([...inputs, ...outputs].map(({ address }) => address));
});

function choose(address: string, isShown: boolean) {
  editor.changeNode(node.id, (now) => {
    const { shown = [], ...rest } = now as ObjectNode;
    const chosen = isShown ? [...shown, address] : shown.filter((each) => each !== address);
    return { ...rest, ...(chosen.length > 0 && { shown: chosen }) };
  });
}
</script>

<template>
  <p v-if="ports.length > 0" class="hint">Choose which ports the node shows. Those of its main functions and those with a link are always there.</p>
  <NodePorts :node="node" :ports="ports" :editor="editor">
    <template #choice="{ port }">
      <input type="checkbox" :disabled="!editor.canEdit.value || always.has(port.address)" :checked="always.has(port.address) || node.shown?.includes(port.address)" @change="(event) => choose(port.address, (event.target as HTMLInputElement).checked)" />
    </template>
  </NodePorts>
</template>

<style scoped>
.hint {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0;
}
</style>

<script setup lang="ts">
/** The ports of a node with their values, and the choice of which of them the node shows. Any can be hidden, except those with a link, which must end somewhere. */
import { computed } from "vue";
import { isBlock, type DrawnNode } from "../types/drawing.ts";
import { hideUnlinked, showPort, withChosenPorts } from "./edit-drawing.ts";
import { linkedPorts, portsOf, viewOf } from "./node-view.ts";
import NodePorts from "./NodePorts.vue";
import type { Editor } from "./use-editor.ts";

const { node, editor } = defineProps<{ node: DrawnNode; editor: Editor; /** Whether the descriptions are on the page. */ isDescribed?: boolean }>();
const known = computed(() => (isBlock(node) ? undefined : editor.known.get(node.object)));
const ports = computed(() => (isBlock(node) ? editor.allPortsOf(node) : portsOf(known.value?.described ?? {})));
const linked = computed(() => linkedPorts(editor.drawing.value, node.id));
/** Those that the node shows as long as the user has not chosen anything. */
const usual = computed(() => {
  if (isBlock(node)) return new Set(ports.value.map(({ address }) => address));
  const { inputs, outputs } = viewOf(withChosenPorts(node, {}), { nodes: [], links: [] }, known.value, false);
  return new Set([...inputs, ...outputs].map(({ address }) => address));
});
const isShown = (address: string) => linked.value.has(address) || (!node.hidden?.includes(address) && (usual.value.has(address) || (!isBlock(node) && node.shown?.includes(address) === true)));
const choose = (address: string, shown: boolean) => editor.changeNode(node.id, (now) => showPort(now, address, shown, usual.value));
/** Also closes a node that shows all of its ports for now, since the choice would otherwise not be seen. */
function hideAll() {
  editor.open.delete(node.id);
  editor.changeNode(node.id, (now) => hideUnlinked(now, ports.value.map(({ address }) => address), linked.value));
}
const isChosen = computed(() => node.hidden !== undefined || (!isBlock(node) && node.shown !== undefined));
const isAnyLeft = computed(() => ports.value.some(({ address }) => isShown(address) && !linked.value.has(address)));
</script>

<template>
  <p v-if="ports.length > 0" class="hint">Choose which ports the node shows. One with a link is always there.</p>
  <div v-if="ports.length > 0 && editor.mayEdit.value" class="choices">
    <button type="button" :disabled="!editor.canEdit.value || !isAnyLeft" @click="hideAll">Hide all without a link</button>
    <button v-if="isChosen" type="button" :disabled="!editor.canEdit.value" @click="editor.changeNode(node.id, (now) => withChosenPorts(now, {}))">Show the usual ones</button>
  </div>
  <NodePorts :node="node" :ports="ports" :editor="editor" :is-described="isDescribed">
    <template #choice="{ port }">
      <input
        type="checkbox"
        :disabled="!editor.canEdit.value || linked.has(port.address)"
        :title="linked.has(port.address) ? 'It has a link, so it cannot be hidden' : undefined"
        :checked="isShown(port.address)"
        @change="(event) => choose(port.address, (event.target as HTMLInputElement).checked)"
      />
    </template>
  </NodePorts>
</template>

<style scoped>
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.hint {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0;
}
</style>

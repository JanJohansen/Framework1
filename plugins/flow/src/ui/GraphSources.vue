<script setup lang="ts">
/** What a graph shows, in the panel at the right: what is linked to each input, and whether it is recorded. What is not begins empty each time the flow is opened. */
import { computed, ref, watch } from "vue";
import type { History } from "@f1/sdk";
import { useCanOpenView, useOpenView } from "@f1/sdk/vue";
import { objectIdOf, type BlockNode } from "../types/flow-graph.ts";
import { portOf } from "./node-view.ts";
import PanelSection from "./PanelSection.vue";
import type { Editor } from "./use-editor.ts";

const { node, editor } = defineProps<{ node: BlockNode; editor: Editor }>();
const openView = useOpenView();
const canOpenExplorer = useCanOpenView("explorer");

const sources = computed(() => {
  const { nodes, links } = editor.flowGraph.value;
  return links.flatMap(({ from, to }) => {
    const source = nodes.find(({ id }) => id === from.node);
    const view = editor.views.value.get(from.node);
    if (to.node !== node.id || !source || !view) return [];
    const id = objectIdOf(editor.flowId, source);
    return [{ id, address: `${id}:${from.port}`, name: `${view.title}, ${portOf(view, from.port)?.label ?? from.port}` }];
  });
});

/** Whether each is recorded, by its address. Missing until F1 has answered. */
const isRecorded = ref<Record<string, boolean>>({});
watch(
  () => sources.value.map(({ address }) => address).join("\n"),
  (joined) => {
    for (const address of joined === "" ? [] : joined.split("\n")) {
      editor.f1.get(address as `${string}:outputs.${string}`, { history: { entries: 1 } }).then(
        (history) => (isRecorded.value[address] = (history as History).recording !== "off"),
        () => {},
      );
    }
  },
  { immediate: true },
);
</script>

<template>
  <PanelSection title="What it shows">
    <p v-if="sources.length === 0">Nothing yet. Link a number or a boolean to one of its inputs</p>
    <div v-for="{ id, address, name } in sources" :key="address" class="source">
      <span>{{ name }}</span>
      <small v-if="isRecorded[address] === true">Recorded</small>
      <template v-else-if="isRecorded[address] === false">
        <small>Not recorded, so it is drawn only from when the flow was opened.{{ canOpenExplorer ? " Recording can be turned on in the Explorer" : "" }}</small>
        <button v-if="canOpenExplorer" type="button" class="quiet" @click="openView('explorer', id)">Show in the Explorer</button>
      </template>
    </div>
  </PanelSection>
</template>

<style scoped>
p {
  margin: 0;
}

.source {
  display: grid;
  justify-items: start;
  overflow-wrap: anywhere;
}

p,
small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

button {
  color: var(--f1-accent);
  padding-inline: 0;
}
</style>

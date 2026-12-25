<script setup lang="ts">
/** What is selected, described and changed in the panel on the right. While nothing is, it is the flow itself. */
import { computed, ref, watch } from "vue";
import { useOpenView } from "@f1/sdk/vue";
import { isBlock, objectIdOf } from "../types/drawing.ts";
import FlowDetails from "./FlowDetails.vue";
import LinkDetails from "./LinkDetails.vue";
import ObjectNodeDetails from "./ObjectNodeDetails.vue";
import BlockDetails from "./BlockDetails.vue";
import ReplaceWindow from "./ReplaceWindow.vue";
import type { Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();
const emit = defineEmits<{ remove: [] }>();
const openView = useOpenView();

const node = computed(() => editor.selectedNode.value);
const link = computed(() => editor.selectedLink.value);
const view = computed(() => node.value && editor.views.value.get(node.value.id));
const problem = computed(() => (node.value ? editor.problemOf(node.value) : link.value ? editor.linkState(link.value).problem : undefined));
const isInExplorer = computed(() => node.value !== undefined && (isBlock(node.value) ? editor.madeObject(node.value.id) : editor.known.get(node.value.object)?.object) !== undefined);

const isReplacing = ref(false);
watch(() => node.value?.id, () => (isReplacing.value = false));

/** Without a name of its own, a node has that of its type. */
function rename(event: Event) {
  const name = (event.target as HTMLInputElement).value.trim();
  editor.changeNode(node.value!.id, ({ name: _, ...rest }) => ({ ...rest, ...(name !== "" && { name }) }), "name");
}
</script>

<template>
  <div class="details">
    <FlowDetails v-if="editor.selection.value.size === 0" :editor="editor" @remove="emit('remove')" />
    <template v-else>
      <div v-if="node" class="title">
        <input type="text" aria-label="Name of the node" :disabled="!editor.canEdit.value" :value="node.name ?? ''" :placeholder="view!.title" @change="rename" />
        <small v-if="view!.subtitle">{{ view!.subtitle }}</small>
      </div>
      <h2 v-else-if="link">Link</h2>
      <h2 v-else>{{ editor.selection.value.size }} selected</h2>
      <p v-if="problem" class="problem" role="status">{{ problem }}</p>
      <template v-if="node">
        <BlockDetails v-if="isBlock(node)" :key="node.id" :node="node" :editor="editor" />
        <ObjectNodeDetails v-else :key="`object ${node.id}`" :node="node" :editor="editor" />
      </template>
      <LinkDetails v-else-if="link" :link="link" :editor="editor" />
      <div class="choices">
        <button v-if="node && isInExplorer" type="button" @click="openView('explorer', objectIdOf(editor.flowId, node))">Show in the Explorer</button>
        <button v-if="node && !isBlock(node) && editor.mayEdit.value" type="button" :disabled="!editor.canEdit.value" title="Shows another object here, and moves the links to it" @click="isReplacing = true">Replace …</button>
        <button v-if="editor.mayEdit.value" type="button" :disabled="!editor.canEdit.value" @click="editor.removeSelected()">Remove</button>
      </div>
      <ReplaceWindow v-if="isReplacing && node && !isBlock(node)" :node="node" :editor="editor" @close="isReplacing = false" />
    </template>
  </div>
</template>

<style scoped>
.details {
  align-content: start;
  display: grid;
  gap: 0.75rem;
  /* A long word in a column would otherwise make it wider than the panel. */
  grid-template-columns: minmax(0, 1fr);
}

h2 {
  color: var(--f1-text);
  font-size: 1rem;
  margin: 0;
}

.title input {
  font-weight: 600;
  width: 100%;
}

small {
  color: var(--f1-quiet);
}

.problem {
  color: var(--f1-bad);
  margin: 0;
  overflow-wrap: anywhere;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>

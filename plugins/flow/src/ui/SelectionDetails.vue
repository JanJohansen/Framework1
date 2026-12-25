<script setup lang="ts">
/** What is selected, described and changed in the panel on the right. While nothing is, it is the flow itself. */
import { computed, ref, watch } from "vue";
import { ObjectProperties } from "@f1/explorer-sdk";
import { ChoiceControl, genericLook, useIsOffered, useOpenView } from "@f1/sdk/vue";
import { isBlock, objectIdOf } from "../types/drawing.ts";
import { isChangedFrom, readVersionName } from "../types/script-types.ts";
import { detailOf, roomsOf } from "./candidates.ts";
import FlowDetails from "./FlowDetails.vue";
import FoldedPart from "./FoldedPart.vue";
import LinkDetails from "./LinkDetails.vue";
import BlockDetails from "./BlockDetails.vue";
import ReplaceWindow from "./ReplaceWindow.vue";
import ShownPorts from "./ShownPorts.vue";
import NodeIcon from "./NodeIcon.vue";
import type { Editor } from "./use-editor.ts";
import type { Flows } from "./use-flows.ts";

const { editor, flows } = defineProps<{ editor: Editor; flows: Flows }>();
const emit = defineEmits<{ remove: [] }>();
const openView = useOpenView();
/** Not when the Explorer is disabled. The rest of the panel works without it. */
const hasProperties = useIsOffered(ObjectProperties);

const node = computed(() => editor.selectedNode.value);
const link = computed(() => editor.selectedLink.value);
const view = computed(() => node.value && editor.views.value.get(node.value.id));
const problem = computed(() => (node.value ? editor.problemOf(node.value) : link.value ? editor.linkState(link.value).problem : undefined));
const isInExplorer = computed(() => node.value !== undefined && (isBlock(node.value) ? editor.madeObject(node.value.id) : editor.known.get(node.value.object)?.object) !== undefined);

/** What the node can look like, when a plugin has made something for it. */
const looks = computed(() => (node.value ? editor.looksOf(node.value) : []));
const lookChoices = computed(() => [...looks.value.map(({ key, label }) => ({ value: key, name: label })), { value: genericLook, name: "Generic" }]);
const chosenKey = computed(() => (node.value?.look === genericLook ? genericLook : (looks.value.find(({ key }) => key === node.value?.look) ?? looks.value[0])?.key));

const isReplacing = ref(false);
watch(() => node.value?.id, () => (isReplacing.value = false));

/** The name of the type of a block. */
const typeTitle = computed(() => (node.value && isBlock(node.value) ? (editor.types.find(node.value.type)?.title ?? readVersionName(node.value.type)?.slug ?? node.value.type) : undefined));
/** What the node is, such as "Toggle", "Room light, version 2" or "Light, Kitchen". */
const what = computed(() => {
  const shown = node.value;
  if (!shown) return "";
  if (!isBlock(shown)) {
    const object = editor.known.live(shown.object);
    const type = object?.type ?? shown.described?.type;
    return type ? detailOf(type, object ? roomsOf(object) : (shown.described?.room ?? [])) : editor.known.get(shown.object)?.isLoaded ? "Unknown type" : "";
  }
  const version = readVersionName(shown.type);
  return [typeTitle.value, version && `version ${version.number}`, isChangedFrom(shown, editor.types.find) && "changed"].filter(Boolean).join(", ");
});

/** Without a name of its own, a node is called what it is. */
function rename(event: Event) {
  const box = event.target as HTMLInputElement;
  const name = box.value.trim();
  const { id } = node.value!;
  editor.changeNode(id, ({ name: _, ...rest }) => ({ ...rest, ...(name !== "" && name !== typeTitle.value && { name }) }), "name");
  box.value = editor.views.value.get(id)!.title;
}
</script>

<template>
  <div class="details">
    <FlowDetails v-if="editor.selection.value.size === 0" :editor="editor" @remove="emit('remove')" />
    <template v-else>
      <div v-if="node" class="title">
        <input type="text" aria-label="Name of the node" :disabled="!editor.canEdit.value" :value="view!.title" @change="rename" />
        <p v-if="what" class="type"><NodeIcon :type="isBlock(node) ? node.type : undefined" /> {{ what }}</p>
      </div>
      <h2 v-else-if="link">Link</h2>
      <h2 v-else>{{ editor.selection.value.size }} selected</h2>
      <p v-if="problem" class="problem" role="status">{{ problem }}</p>
      <template v-if="node">
        <BlockDetails v-if="isBlock(node)" :key="node.id" :node="node" :editor="editor" />
        <FoldedPart v-else name="ports" title="Shown ports" starts-open><ShownPorts :key="`object ${node.id}`" :node="node" :editor="editor" /></FoldedPart>
        <div v-if="looks.length > 0" class="look">
          <label for="node-look">Look</label>
          <ChoiceControl id="node-look" label="Look" :choices="lookChoices" :model-value="chosenKey" :disabled="!editor.canEdit.value" @update:model-value="(key) => editor.chooseLook(node!.id, key)" />
          <small v-if="editor.lookProblemOf(node)" class="problem" role="alert">{{ editor.lookProblemOf(node) }}</small>
        </div>
      </template>
      <LinkDetails v-else-if="link" :link="link" :editor="editor" />
      <div class="choices">
        <button v-if="node && isInExplorer" type="button" @click="openView('explorer', objectIdOf(editor.flowId, node))">Show in the Explorer</button>
        <button v-if="node && !isBlock(node) && editor.mayEdit.value" type="button" :disabled="!editor.canEdit.value" title="Shows another object here, and moves the links to it" @click="isReplacing = true">Replace …</button>
        <button v-if="editor.mayEdit.value" type="button" :disabled="!editor.canEdit.value" @click="editor.removeSelected()">Remove</button>
      </div>
      <!-- The keys of the drawing would otherwise remove or move the node while something in here is used. -->
      <FoldedPart v-if="node && !isBlock(node) && isInExplorer && hasProperties" name="object" title="The object itself" data-own-keys>
        <p class="hint">What you do here happens at once, and is not a part of the drawing.</p>
        <ObjectProperties :id="node.object" />
      </FoldedPart>
      <ReplaceWindow v-if="isReplacing && node && !isBlock(node)" :node="node" :editor="editor" :flows="flows" @close="isReplacing = false" />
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

.title {
  display: grid;
  gap: 0.3rem;
}

.hint {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0;
}

.look {
  display: grid;
  font-size: 0.85rem;
  gap: 0.2rem;
}

.type {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  gap: 0.4rem;
  margin: 0;
}

.type svg {
  flex: none;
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

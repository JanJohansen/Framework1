<script setup lang="ts">
/**
 * What is selected, described and changed in the panel on the right. While nothing is, it is the flow itself. A node has its name at the top, tabs for its
 * parts, and at the bottom what is done with it as a whole. A device has the tabs of its object, which the Explorer offers, and any node has "Node", with
 * what it shows in the flow graph.
 */
import { computed, ref, watch } from "vue";
import { tagsOf } from "@f1/sdk";
import { ObjectProperties } from "@f1/explorer-sdk";
import { ChoiceControl, defaultUi, TabsControl, useCanOpenView, useIsOffered, useOpenView } from "@f1/sdk/vue";
import { isBlock, objectIdOf } from "../types/flow-graph.ts";
import { isChangedFrom, isScript, readVersionName } from "../types/script-types.ts";
import BlockDetails from "./BlockDetails.vue";
import { detailOf } from "./candidates.ts";
import EditableTitle from "./EditableTitle.vue";
import FlowDetails from "./FlowDetails.vue";
import LinkDetails from "./LinkDetails.vue";
import NodeIcon from "./NodeIcon.vue";
import PanelSection from "./PanelSection.vue";
import ReplaceWindow from "./ReplaceWindow.vue";
import ShownPorts from "./ShownPorts.vue";
import type { Editor } from "./use-editor.ts";
import { wordingFrom } from "./use-object-list.ts";
import type { Flows } from "./use-flows.ts";

const { editor, flows } = defineProps<{ editor: Editor; flows: Flows }>();
const emit = defineEmits<{ remove: []; /** A node or a link in this flow or another. */ reveal: [place: { flow: string; part: string }] }>();
const openView = useOpenView();
const canOpenExplorer = useCanOpenView("explorer");
const wording = wordingFrom(editor.f1);
/** Not when the Explorer is disabled. The rest of the panel works without it. */
const hasProperties = useIsOffered(ObjectProperties);

const node = computed(() => editor.selectedNode.value);
const link = computed(() => editor.selectedLink.value);
const view = computed(() => node.value && editor.views.value.get(node.value.id));
const problem = computed(() => (node.value ? editor.problemOf(node.value) : link.value ? editor.linkState(link.value).problem : undefined));
const isInExplorer = computed(() => node.value !== undefined && (isBlock(node.value) ? editor.madeObject(node.value.id) : editor.known.get(node.value.object)?.object) !== undefined);

const tabNames = { control: "Control", settings: "Settings", script: "Script", node: "Node", log: "Log", about: "About" } as const;
type Tab = keyof typeof tabNames;
const tabs = computed((): Tab[] => {
  const shown = node.value;
  if (!shown) return [];
  if (!isBlock(shown)) return hasProperties.value && isInExplorer.value ? ["control", "node", "about"] : ["node"];
  return isScript(shown.type) ? ["script", "node", "log"] : ["settings", "node"];
});
/** What the user has chosen, which another node may not have. It is kept, so that "Node" stays open while several nodes are gone through. */
const chosenTab = defineModel<string>("tab");
/** Whether the script is open in the large window. */
const isLarge = defineModel<boolean>("large", { required: true });
const tab = computed(() => tabs.value.find((each) => each === chosenTab.value) ?? tabs.value[0]);

/** What the node can look like, when a plugin has made something for it. */
const looks = computed(() => (node.value ? editor.looksOf(node.value) : []));
const lookChoices = computed(() => [...looks.value.map(({ key, label }) => ({ value: key, name: label })), { value: defaultUi, name: "Default UI" }]);
const chosenKey = computed(() => (node.value?.look === defaultUi ? defaultUi : (looks.value.find(({ key }) => key === node.value?.look) ?? looks.value[0])?.key));

const isReplacing = ref(false);
watch(() => node.value?.id, () => (isReplacing.value = false));

/** The name of the type of a block. */
const typeTitle = computed(() => (node.value && isBlock(node.value) ? (editor.types.find(node.value.type)?.title ?? readVersionName(node.value.type)?.slug ?? node.value.type) : undefined));
/** What the node is, such as "Toggle", "Room light, version 2" or "Lamp, Kitchen". */
const what = computed(() => {
  const shown = node.value;
  if (!shown) return "";
  if (!isBlock(shown)) {
    const object = editor.known.live(shown.object);
    const type = object?.type ?? shown.described?.type;
    return type ? detailOf(type, object ? tagsOf(object) : (shown.described?.tags ?? {}), wording) : editor.known.get(shown.object)?.isLoaded ? "Unknown type" : "";
  }
  const version = readVersionName(shown.type);
  return [typeTitle.value, version && `version ${version.number}`, isChangedFrom(shown, editor.types.find) && "changed"].filter(Boolean).join(", ");
});

/** Shows a link or a block where it is drawn. Anything else is opened in the Explorer. */
function openObject(id: string): boolean {
  const flow = [...flows.byId.value.keys()].find((each) => id.startsWith(`${each}/`));
  if (flow !== undefined) emit("reveal", { flow, part: id.slice(flow.length + 1) });
  return flow !== undefined;
}

/** Without a name of its own, a node is called what it is. */
function rename(name: string) {
  editor.changeNode(node.value!.id, ({ name: _, ...rest }) => ({ ...rest, ...(name !== "" && name !== typeTitle.value && { name }) }), "name");
}
</script>

<template>
  <div class="details">
    <FlowDetails v-if="editor.selection.value.size === 0" :editor="editor" @remove="emit('remove')" />
    <template v-else>
      <header v-if="node">
        <EditableTitle :key="node.id" :title="view!.title" what="node" :can-edit="editor.canEdit.value" @rename="rename" />
        <p v-if="what && what !== view!.title" class="type"><NodeIcon :type="isBlock(node) ? node.type : undefined" /> {{ what }}</p>
      </header>
      <h2 v-else-if="link">Link</h2>
      <h2 v-else>{{ editor.selection.value.size }} selected</h2>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <p v-if="node && editor.lookProblemOf(node)" class="problem" role="alert">{{ editor.lookProblemOf(node) }}</p>
      <template v-if="node">
        <TabsControl v-if="tabs.length > 1" :label="`Parts of ${view!.title}`" :tabs="tabs.map((each) => ({ value: each, name: tabNames[each] }))" :model-value="tab" @update:model-value="(chosen: string) => (chosenTab = chosen)" />
        <!-- It is there also while another tab is open, so that the cursor, what can be undone and the lines of the log are kept. -->
        <BlockDetails v-if="isBlock(node)" v-model:large="isLarge" :key="node.id" :node="node" :editor="editor" :tab="tab" />
        <div v-if="tab === 'node'" class="part" role="tabpanel" aria-label="Node">
          <ShownPorts :key="node.id" :node="node" :editor="editor" :is-described="isBlock(node) || !tabs.includes('control')" />
          <PanelSection v-if="looks.length > 0" title="Look">
            <ChoiceControl id="node-look" label="Look" :choices="lookChoices" :model-value="chosenKey" :disabled="!editor.canEdit.value" @update:model-value="(key) => editor.chooseLook(node!.id, key)" />
          </PanelSection>
        </div>
        <!-- The keys of the flow graph would otherwise remove or move the node while something in here is used. -->
        <div v-else-if="!isBlock(node) && (tab === 'control' || tab === 'about')" class="part" role="tabpanel" :aria-label="tabNames[tab]" data-own-keys>
          <ObjectProperties :id="node.object" :part="tab" :open-object="openObject" />
          <p class="hint">Changes here take effect at once, and are not part of the flow graph.</p>
        </div>
      </template>
      <LinkDetails v-else-if="link" :link="link" :editor="editor" />
      <footer v-if="editor.mayEdit.value || (node && isInExplorer && canOpenExplorer)">
        <button v-if="node && isInExplorer && canOpenExplorer" type="button" @click="openView('explorer', objectIdOf(editor.flowId, node))">Show in the Explorer</button>
        <button v-if="node && !isBlock(node) && editor.mayEdit.value" type="button" :disabled="!editor.canEdit.value" title="Shows another object here, and moves the links to it" @click="isReplacing = true">Replace …</button>
        <button v-if="editor.mayEdit.value" type="button" class="danger" :disabled="!editor.canEdit.value" @click="editor.removeSelected()">Remove</button>
      </footer>
      <ReplaceWindow v-if="isReplacing && node && !isBlock(node)" :node="node" :editor="editor" :flows="flows" @close="isReplacing = false" />
    </template>
  </div>
</template>

<style scoped>
.details {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 3);
  min-height: 100%;
}

.part {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  /* A long word in a column would otherwise make it wider than the panel. */
  grid-template-columns: minmax(0, 1fr);
}

h2 {
  font-size: var(--f1-text-title);
  font-weight: 700;
  margin: 0;
}

.hint {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  margin: 0;
}

.type {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  gap: calc(var(--f1-step) * 1.5);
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

/* What is done with the node as a whole is at the bottom, away from everything about its parts. */
footer {
  border-top: 1px solid var(--f1-border);
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 1.5);
  margin-top: auto;
  padding-top: calc(var(--f1-step) * 3);
}

footer button {
  font-size: var(--f1-text-small);
  padding-inline: calc(var(--f1-step) * 2.5);
}

footer .danger {
  margin-left: auto;
}
</style>

<script setup lang="ts">
/**
 * The view of the plugin: the flows and what can be put in them on the left, the open flow in the middle, and what is selected in it on the right. The
 * web address says which flow is open. Without one, it is the one that was open last.
 */
import { computed, effectScope, onScopeDispose, ref, shallowRef, watch, type EffectScope } from "vue";
import { NodeTemplate } from "@f1/flow-sdk";
import { useF1, useFills, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import type { ExportChoice } from "../types/export-file.ts";
import DeployButton from "./DeployButton.vue";
import DeployStatus from "./DeployStatus.vue";
import ExportWindow from "./ExportWindow.vue";
import FlowCanvas from "./FlowCanvas.vue";
import FlowTree from "./FlowTree.vue";
import ImportWindow from "./ImportWindow.vue";
import LeftPanel from "./LeftPanel.vue";
import ScriptTypeWindow from "./ScriptTypeWindow.vue";
import { useRemembered } from "./remembered.ts";
import SelectionDetails from "./SelectionDetails.vue";
import { useEditor, type Editor } from "./use-editor.ts";
import { useFlows } from "./use-flows.ts";
import { useRights } from "./use-rights.ts";
import { useScriptTypes } from "./use-script-types.ts";
import ViewButtons from "./ViewButtons.vue";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const f1 = useF1();
const flows = useFlows(f1);
const types = useScriptTypes(f1, flows);
const shownType = computed(() => (types.shown.value === undefined ? undefined : types.bySlug.value.get(types.shown.value)));
const { mayEdit, isNarrow } = useRights(f1);
const tab = ref<"flows" | "blocks" | "objects">("flows");

const last = useRemembered<string>("last", "");
const flowId = computed(() => (path ? `flow/${path}` : flows.byId.value.has(last.value) ? last.value : undefined));
watch(flowId, (id) => id !== undefined && (last.value = id), { immediate: true });

/** What is to be shown in another flow, which is opened first. */
let wanted: { flow: string; part: string } | undefined;
const fills = useFills(NodeTemplate);
// What is on the left stays as it is when another flow is opened, so the editor of a flow is not a component of its own.
const editor = shallowRef<Editor>();
let opened: EffectScope | undefined;
watch(
  flowId,
  (id) => {
    opened?.stop();
    opened = effectScope(true);
    editor.value = id === undefined ? undefined : opened.run(() => useEditor(id, f1, types, () => fills.value));
    if (wanted && wanted.flow === id) editor.value?.reveal(wanted.part);
    wanted = undefined;
  },
  { immediate: true },
);
onScopeDispose(() => opened?.stop());

/** On a phone, a panel covers the flow, so it is closed when something in the flow is chosen. Elsewhere, the page remembers whether it is open. */
const isLeftOpen = ref(false);
const isRightOpen = ref(false);
function open(id: string) {
  types.shown.value = undefined;
  isLeftOpen.value = false;
  changePath(id.slice(id.indexOf("/") + 1));
}
/** Shows a node or a link where it is drawn, in whichever flow that is. */
function reveal(place: { flow: string; part: string }) {
  isRightOpen.value = false;
  if (place.flow === flowId.value) return editor.value!.reveal(place.part);
  wanted = place;
  open(place.flow);
}
const exporting = shallowRef<ExportChoice>();
/** What is in the file that the user has chosen, and the folder that it was chosen for. */
const importing = shallowRef<{ text: string; inside?: string }>();
function exportType() {
  exporting.value = { what: "type", slug: types.shown.value! };
  types.shown.value = undefined;
}
/** Shows what has come from the file. */
function imported([first]: readonly string[]) {
  importing.value = undefined;
  if (first === undefined) tab.value = "blocks";
  else open(first);
}
/** The address would otherwise lead to something that is gone. */
function removed(id: string) {
  if (id === flowId.value) changePath();
}
/** Done here and not in the panel, which is gone as soon as the flow is. */
async function remove() {
  const { flowId: id } = editor.value!;
  if (await editor.value!.remove()) removed(id);
}

const exists = computed(() => editor.value?.exists.value === true);
const title = computed(() => (exists.value ? editor.value!.name.value : "Flows"));
</script>

<template>
  <ViewTemplate :title="title" edge-to-edge :left-open="isNarrow ? isLeftOpen : undefined" :right-open="isNarrow ? isRightOpen : undefined" @update:left-open="(open) => (isLeftOpen = open)" @update:right-open="(open) => (isRightOpen = open)">
    <template v-if="editor && exists && mayEdit" #toolbar>
      <DeployStatus :editor="editor" />
      <button type="button" class="quiet icon" title="Undo (Ctrl+Z)" aria-label="Undo" :disabled="!editor.canEdit.value || !editor.steps.canUndo" @click="editor.undo()">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" /></svg>
      </button>
      <button type="button" class="quiet icon" title="Redo (Ctrl+Y)" aria-label="Redo" :disabled="!editor.canEdit.value || !editor.steps.canRedo" @click="editor.redo()">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3" /></svg>
      </button>
      <button type="button" title="Go back to what was deployed" :disabled="!editor.canEdit.value || !editor.hasDraft.value || !editor.isDeployed.value || editor.isBusy.value" @click="editor.discard()">Discard</button>
      <DeployButton :editor="editor" />
    </template>
    <template #left><LeftPanel v-model:tab="tab" :f1="f1" :flows="flows" :types="types" :editor="exists ? editor : undefined" :selected="flowId" :may-edit="mayEdit" @open="open" @removed="removed" @export="(choice) => (exporting = choice)" @import="(text, inside) => (importing = { text, inside })" /></template>
    <template v-if="!editor">
      <!-- On a phone, the panel on the left is closed at first. -->
      <div v-if="isNarrow" class="message"><FlowTree :f1="f1" :flows="flows" search="" :selected="undefined" :may-edit="mayEdit" @open="open" /></div>
      <p v-else-if="flows.isLoaded.value" class="message">{{ flows.byId.value.size === 0 ? "There are no flows yet. Make one on the left" : "Choose a flow on the left" }}</p>
    </template>
    <p v-else-if="!editor.isLoaded.value" class="message">Loading …</p>
    <p v-else-if="!exists" class="message">There is no flow at this address. It may have been removed.</p>
    <div v-else class="middle">
      <FlowCanvas :key="editor.flowId" :editor="editor" />
      <ViewButtons :editor="editor" />
      <p v-if="editor.notice.value" class="notice" role="alert">{{ editor.notice.value }} <button type="button" class="quiet" aria-label="Close the message" @click="editor.notice.value = ''">✕</button></p>
    </div>
    <template v-if="editor && exists" #right><SelectionDetails :key="editor.flowId" :editor="editor" :flows="flows" @remove="remove" @reveal="reveal" /></template>
    <ScriptTypeWindow v-if="shownType" :key="shownType.id" :slug="types.shown.value!" :type="shownType" :types="types" :editor="exists ? editor : undefined" :may-edit="mayEdit" @close="types.shown.value = undefined" @open="open" @export="exportType" />
    <ExportWindow v-if="exporting" :choice="exporting" :f1="f1" :flows="flows" :types="types" :editor="exists ? editor : undefined" @close="exporting = undefined" />
    <ImportWindow v-if="importing" :text="importing.text" :inside="importing.inside" :f1="f1" :types="types" @close="importing = undefined" @done="imported" />
  </ViewTemplate>
</template>

<style scoped>
.middle {
  height: 100%;
  position: relative;
}

.message {
  margin: 1rem;
}

.icon {
  align-items: center;
  display: flex;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0;
}

.notice {
  align-items: center;
  background: var(--f1-card);
  border: 1px solid var(--f1-warning);
  border-radius: var(--f1-radius);
  display: flex;
  gap: 0.5rem;
  left: 0.75rem;
  margin: 0;
  max-width: calc(100% - 1.5rem);
  padding: 0.25rem 0.25rem 0.25rem 0.75rem;
  position: absolute;
  top: 0.75rem;
}
</style>

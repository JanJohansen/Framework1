<script setup lang="ts">
/**
 * The view of the plugin: the flows and what can be put in them on the left, the open flow in the middle, and what is selected in it on the right. The
 * web address says which flow is open and what is seen of it, see `flow-address.ts`. Without a flow, it is the one that was open last.
 */
import { computed, effectScope, nextTick, onScopeDispose, ref, shallowRef, watch, type EffectScope } from "vue";
import { NodeTemplate } from "@f1/flow-sdk";
import { momentText } from "@f1/sdk";
import { Icon, ProgressText, ViewTemplate, useF1, useFills, useViewPath } from "@f1/sdk/vue";
import { isBlock } from "../types/drawing.ts";
import type { ExportChoice } from "../types/export-file.ts";
import { isScript } from "../types/script-types.ts";
import DeployButton from "./DeployButton.vue";
import DeployStatus from "./DeployStatus.vue";
import { pathOf, placeIn } from "./flow-address.ts";
import ExportWindow from "./ExportWindow.vue";
import FlowCanvas from "./FlowCanvas.vue";
import FlowOverview from "./FlowOverview.vue";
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

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const f1 = useF1();
const flows = useFlows(f1);
const types = useScriptTypes(f1, flows);
const shownType = computed(() => (types.shown.value === undefined ? undefined : types.bySlug.value.get(types.shown.value)));
const { mayEdit, isNarrow, isAdministrator } = useRights(f1);
const tab = ref<"flows" | "blocks" | "objects">("flows");

const shortIdOf = (id: string) => id.slice(id.indexOf("/") + 1);
const last = useRemembered<string>("last", "");
const place = computed(() => (path ? placeIn(path) : undefined));
const flowId = computed(() => (place.value ? `flow/${place.value.flow}` : flows.byId.value.has(last.value) ? last.value : undefined));
watch(flowId, (id) => id !== undefined && (last.value = id), { immediate: true });

/** What is to be shown in another flow, which is opened first. */
let wanted: { flow: string; part: string } | undefined;
const fills = useFills(NodeTemplate);
// What is on the left stays as it is when another flow is opened, so the editor of a flow is not a component of its own.
const editor = shallowRef<Editor>();
let opened: EffectScope | undefined;
/** The tab of the panel that the user has chosen. */
const nodeTab = ref<string>();
/** The script that is in the large window. A node that is not a script has none, whatever an address says. */
const largeNode = ref<string>();
const isLarge = computed({
  get() {
    const node = editor.value?.selectedNode.value;
    return node !== undefined && isBlock(node) && isScript(node.type) && node.id === largeNode.value;
  },
  set: (wanted) => void (largeNode.value = wanted ? editor.value?.selectedNode.value?.id : undefined),
});
function goToPlace() {
  nodeTab.value = place.value?.tab;
  largeNode.value = place.value?.isLarge ? place.value.selected[0] : undefined;
  editor.value?.goTo(place.value?.selected ?? [], place.value?.seen);
}
watch(
  flowId,
  (id) => {
    opened?.stop();
    opened = effectScope(true);
    editor.value = id === undefined ? undefined : opened.run(() => useEditor(id, f1, types, () => fills.value));
    goToPlace();
    if (wanted && wanted.flow === id) editor.value?.reveal(wanted.part);
    wanted = undefined;
  },
  { immediate: true },
);
onScopeDispose(() => opened?.stop());

// The address follows what the user does, and the user follows the address, such as with the back button.
/** The address of what is seen now, once the flow is shown. A tab says nothing while there is no node that it is a part of. */
const seenPath = computed(() => {
  const shown = editor.value;
  if (!shown?.area.isShown.value) return undefined;
  return pathOf({ flow: shortIdOf(shown.flowId), selected: [...shown.selection.value], ...(shown.selectedNode.value && { tab: nodeTab.value }), isLarge: isLarge.value, seen: shown.area.seen.value });
});
/** In milliseconds. While the drawing is moved, the address waits until it stands still, since a browser allows only so many changes. */
const addressPause = 200;
let waiting: ReturnType<typeof setTimeout> | undefined;
/** What this view has put in the address itself and has not got back yet. The user can have moved on meanwhile, and must not be taken back to it. */
let noted: string | undefined;
/** Says in the address what is seen, without a new step for the back button. */
function noteAddress() {
  clearTimeout(waiting);
  if (seenPath.value === undefined || seenPath.value === path || editor.value!.flowId !== flowId.value) return;
  noted = seenPath.value;
  changePath(noted, { replaces: true });
  // It has come back by then, if it was a change at all.
  void nextTick(() => (noted = undefined));
}
watch(seenPath, () => {
  clearTimeout(waiting);
  waiting = setTimeout(noteAddress, addressPause);
});
// At once, since the next thing that the user does can lead away from here.
watch([() => editor.value?.selection.value, nodeTab, isLarge], noteAddress);
watch(
  () => path,
  (now, before) => {
    const isNoted = now === noted;
    noted = undefined;
    if (isNoted) return;
    clearTimeout(waiting);
    // Another flow has got an editor of its own above.
    if (now === seenPath.value || (now !== undefined && before !== undefined && placeIn(now).flow !== placeIn(before).flow)) return;
    if (now === undefined) noteAddress();
    else goToPlace();
  },
);
onScopeDispose(() => clearTimeout(waiting));

/** On a phone, a panel covers the flow, so it is closed when something in the flow is chosen. Elsewhere, the page remembers whether it is open. */
const isLeftOpen = ref(false);
const isRightOpen = ref(false);
// What was opened beside the flow would otherwise cover it when the window gets narrow.
watch(isNarrow, () => (isLeftOpen.value = isRightOpen.value = false));
/** The large window belongs to the panel, which is therefore open as long as the window is, and afterwards as it was. */
const rightOpen = computed(() => isLarge.value || (isNarrow.value ? isRightOpen.value : undefined));
function open(id: string, part?: string) {
  types.shown.value = undefined;
  isLeftOpen.value = false;
  // The one that is open stays as the user sees it.
  if (id === flowId.value && part === undefined) return;
  noteAddress();
  changePath(pathOf({ flow: shortIdOf(id), selected: part === undefined ? [] : [part] }));
}
/** Shows a node or a link where it is drawn, in whichever flow that is. The back button returns to what was seen before. */
function reveal(place: { flow: string; part: string }) {
  isRightOpen.value = false;
  const isHere = place.flow === flowId.value;
  if (!isHere) wanted = place;
  open(place.flow, place.part);
  if (isHere) editor.value!.reveal(place.part);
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
  if (id !== flowId.value) return;
  last.value = "";
  changePath();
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
  <ViewTemplate :title="title" edge-to-edge :left-open="isNarrow ? isLeftOpen : undefined" :right-open="rightOpen" :right-shows="editor?.selectedNode.value?.id ?? editor?.selectedLink.value?.id" @update:left-open="(open) => (isLeftOpen = open)" @update:right-open="(open) => (isRightOpen = open)">
    <template v-if="editor && exists && mayEdit" #toolbar>
      <DeployStatus :editor="editor" />
      <!-- They come and go with what has been changed. What is always there is after them, at the end, so that it never moves. -->
      <button v-if="editor.hasDraft.value && editor.isDeployed.value" type="button" title="Go back to what was deployed" :disabled="!editor.canEdit.value || editor.isBusy.value" @click="editor.discard()">Discard</button>
      <DeployButton :editor="editor" />
      <button type="button" class="quiet icon" title="Undo (Ctrl+Z)" aria-label="Undo" :disabled="!editor.canEdit.value || !editor.steps.canUndo" @click="editor.undo()">
        <Icon name="undo" />
      </button>
      <button type="button" class="quiet icon" title="Redo (Ctrl+Y)" aria-label="Redo" :disabled="!editor.canEdit.value || !editor.steps.canRedo" @click="editor.redo()">
        <Icon name="redo" />
      </button>
    </template>
    <template #left><LeftPanel v-model:tab="tab" :f1="f1" :flows="flows" :types="types" :editor="exists ? editor : undefined" :selected="flowId" :may-edit="mayEdit" @open="open" @removed="removed" @export="(choice) => (exporting = choice)" @import="(text, inside) => (importing = { text, inside })" /></template>
    <template v-if="!editor">
      <!-- On a phone, the panel on the left is closed at first. -->
      <div v-if="isNarrow" class="message"><FlowTree :f1="f1" :flows="flows" search="" :selected="undefined" :may-edit="mayEdit" @open="open" /></div>
      <FlowOverview v-else-if="flows.byId.value.size > 0" :flows="flows" @open="open" />
      <p v-else-if="flows.isLoaded.value" class="message">{{ mayEdit ? "There are no flows yet. Make the first with “New flow” on the left. A flow links objects, such as a button to what it turns on." : "There are no flows yet. An administrator can make them." }}</p>
    </template>
    <p v-else-if="!editor.isLoaded.value" class="message"><ProgressText text="Loading" /></p>
    <p v-else-if="!exists" class="message">There is no flow at this address. It may have been removed.</p>
    <div v-else class="middle">
      <FlowCanvas :key="editor.flowId" :editor="editor" />
      <div class="notices">
        <p v-if="editor.notice.value" class="notice" role="alert">{{ editor.notice.value }} <button type="button" class="quiet" aria-label="Close the message" @click="editor.notice.value = ''">✕</button></p>
        <!-- Also on a phone, where nothing can be drawn, since something that goes wrong must be possible to take back from anywhere. -->
        <div v-if="editor.byAgent.value && isAdministrator" class="notice by-agent" role="status">
          <span>An agent deployed this flow {{ momentText(editor.byAgent.value.at, "minutes") }}.</span>
          <button type="button" :disabled="editor.isBusy.value" @click="editor.keepChange">Keep it</button>
          <button type="button" :disabled="editor.isBusy.value" :title="editor.byAgent.value.hasBefore ? 'Deploys the version from before the agent changed it' : 'The flow stops, and its drawing becomes a draft'" @click="editor.bringBack">{{ editor.byAgent.value.hasBefore ? "Restore the previous version" : "Make it a draft again" }}</button>
        </div>
      </div>
    </div>
    <template v-if="editor && exists" #right><SelectionDetails :key="editor.flowId" v-model:tab="nodeTab" v-model:large="isLarge" :editor="editor" :flows="flows" @remove="remove" @reveal="reveal" /></template>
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
  margin: calc(var(--f1-step) * 4);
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
  gap: calc(var(--f1-step) * 2);
  margin: 0;
  padding: var(--f1-step) var(--f1-step) var(--f1-step) calc(var(--f1-step) * 3);
  pointer-events: auto;
}

/* The drawing can still be used between and beside them. */
.notices {
  align-items: flex-start;
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 2);
  left: 0.75rem;
  max-width: calc(100% - 1.5rem);
  pointer-events: none;
  position: absolute;
  top: 0.75rem;
}

.by-agent {
  border-color: var(--f1-line);
  flex-wrap: wrap;
}
</style>

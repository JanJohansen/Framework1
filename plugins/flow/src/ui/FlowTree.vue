<script setup lang="ts">
/** All flows, in the tree of folders that the user has made. The engine has the tree, so that all browsers show the same one. */
import { computed, useTemplateRef } from "vue";
import type { LiveObject, Scope, Subscription } from "@f1/sdk";
import { TreeControl, type TreeActions, type TreeEntry } from "@f1/sdk/vue";
import type { ExportChoice } from "../types/export-file.ts";
import { flowTree, type FlowTree } from "../types/flow-tree.ts";
import { engineId } from "../types/flow-types.ts";
import type { Flows } from "./use-flows.ts";

const { f1, flows } = defineProps<{ f1: Scope; flows: Flows; search: string; selected: string | undefined; mayEdit: boolean }>();
const emit = defineEmits<{ open: [flow: string]; removed: [flow: string]; export: [choice: ExportChoice]; /** What is in the file that the user has chosen, and the folder that it is for. */ import: [text: string, inside?: string] }>();

const engine = f1.subscribe(engineId) as Subscription<LiveObject | undefined>;
const entries = computed(() => {
  const entriesOf = (items: FlowTree): TreeEntry[] =>
    items.map((item) => {
      if (flowTree.isFolder(item)) return { key: item.folder, name: item.name, items: entriesOf(item.items) };
      const { name, status, problem, hasDraft, isDisabled } = flows.byId.value.get(item.flow)!;
      return { key: item.flow, name, isDisabled, hint: [`${name}: ${status}`, problem, hasDraft && "Has changes that are not deployed"].filter(Boolean).join("\n") };
    });
  return entriesOf(flowTree.withLeaves((engine.data?.outputs.tree?.value ?? []) as FlowTree, [...flows.byId.value.keys()]));
});
const flowOf = (key: string) => flows.byId.value.get(key);

const askEngine = (call: string, given: Record<string, unknown>) => f1.call(`${engineId}:calls.${call}`, given);
const inFolder = (inside: string | undefined) => (inside === undefined ? {} : { inside });
const actions: TreeActions = {
  add: async (name, inside) => emit("open", (await askEngine("create", { name, ...inFolder(inside) })) as string),
  rename: (flow, name) => f1.call(`${flow}:calls.rename`, { name }),
  async remove(flow) {
    await f1.call(`${flow}:calls.remove`);
    emit("removed", flow);
  },
  addFolder: (name, inside) => askEngine("addFolder", { name, ...inFolder(inside) }),
  renameFolder: (folder, name) => askEngine("renameFolder", { folder, name }),
  removeFolder: (folder) => askEngine("removeFolder", { folder }),
  move: (item, place) => askEngine("moveInTree", { item, ...place }),
};
const setDisabled = (flow: string, value: boolean) => f1.call(`${flow}:calls.setDisabled`, { value });

const files = useTemplateRef("files");
let importInside: string | undefined;
function chooseFile(inside?: string) {
  importInside = inside;
  files.value!.click();
}
async function read() {
  const file = files.value!.files?.[0];
  if (!file) return;
  const text = await file.text();
  // The same file can then be chosen again.
  files.value!.value = "";
  emit("import", text, importInside);
}
</script>

<template>
  <TreeControl
    label="Flows"
    leaf="flow"
    :entries="entries"
    :actions="actions"
    :is-loaded="flows.isLoaded.value"
    :search="search"
    :selected="selected"
    :may-edit="mayEdit"
    remove-question="Remove the flow and everything that it makes? This cannot be undone."
    empty-text="There are no flows yet. A flow links the things in your home, such as a switch to a lamp, and decides what happens in between."
    @open="(flow: string) => emit('open', flow)"
  >
    <template #more>
      <button type="button" class="quiet" @click="chooseFile()">Import …</button>
      <button type="button" class="quiet" @click="emit('export', { what: 'everything' })">Export everything …</button>
    </template>
    <template #mark="{ key }"><span class="dot" :class="flowOf(key)?.status.toLowerCase().replace(' ', '-')" role="img" :aria-label="flowOf(key)?.status"></span></template>
    <template #badges="{ key }">
      <small v-if="flowOf(key)?.isDisabled">Disabled</small>
      <small v-else-if="flowOf(key)?.hasDraft" class="changed">Changed</small>
    </template>
    <template #buttons="{ key, isBusy, run }">
      <button v-if="flowOf(key) && flowOf(key)!.status !== 'Not deployed'" type="button" class="quiet icon" :disabled="isBusy" :aria-label="`${flowOf(key)!.isDisabled ? 'Enable' : 'Disable'} ${flowOf(key)!.name}`" :title="flowOf(key)!.isDisabled ? 'Enable the flow' : 'Disable the flow, so that it does nothing until it is enabled again'" @click="run(() => setDisabled(key, !flowOf(key)!.isDisabled))">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="flowOf(key)!.isDisabled ? 'M7 5l12 7-12 7z' : 'M8 5v14M16 5v14'" /></svg>
      </button>
    </template>
    <template #menu="{ key, isFolder, open }">
      <!-- The folder is expanded, so that what comes in it is seen. -->
      <button v-if="isFolder" type="button" class="quiet" title="Puts what is in a file in this folder" @click="open(), chooseFile(key)">Import …</button>
      <button type="button" class="quiet" @click="emit('export', isFolder ? { what: 'folder', folder: key } : { what: 'flow', flow: key })">Export …</button>
    </template>
  </TreeControl>
  <input ref="files" type="file" accept=".json,application/json" hidden aria-label="File to import" @change="read" />
</template>

<style scoped>
.dot {
  border: 1.5px solid var(--f1-quiet);
  border-radius: 50%;
  box-sizing: border-box;
  flex: none;
  height: 0.55rem;
  margin: 0 0.125rem;
  width: 0.55rem;
}

.runs {
  background: var(--f1-good);
  border-color: var(--f1-good);
}

.stopped {
  background: var(--f1-bad);
  border-color: var(--f1-bad);
}

small {
  color: var(--f1-quiet);
  flex: none;
  font-size: 0.75rem;
}

.changed {
  color: var(--f1-warning);
}

.icon {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex: none;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0;
}

.icon:hover {
  color: var(--f1-text);
}
</style>

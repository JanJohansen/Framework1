<script setup lang="ts">
/** All flows, in a tree of folders that the user makes. Something new comes at the top level here, and in a folder from its menu. */
import { useTemplateRef } from "vue";
import type { Scope } from "@f1/sdk";
import type { ExportChoice } from "../types/export-file.ts";
import FlowTreeItems from "./FlowTreeItems.vue";
import SmallMenu from "./SmallMenu.vue";
import TreeNameField from "./TreeNameField.vue";
import { useFlowTree } from "./use-flow-tree.ts";
import type { Flows } from "./use-flows.ts";

const { f1, flows, search } = defineProps<{ f1: Scope; flows: Flows; search: string; selected: string | undefined; mayEdit: boolean }>();
const emit = defineEmits<{ open: [flow: string]; removed: [flow: string]; export: [choice: ExportChoice]; /** What is in the file that the user has chosen, and the folder that it is for. */ import: [text: string, inside?: string] }>();
const tree = useFlowTree(f1, flows, () => search);
const { shown, isEmpty, state } = tree;

async function add(what: "flow" | "folder", name: string, inside?: string) {
  const made = await tree.add(what, name, inside);
  if (what === "flow" && made !== undefined) emit("open", made);
}

const files = useTemplateRef("files");
let importInside: string | undefined;
/** Lets the user choose a file. The folder is opened, so that what comes in it is seen. */
function chooseFile(inside?: string) {
  importInside = inside;
  if (inside !== undefined) tree.setOpen(inside, true);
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
  <!-- The keys of the drawing, such as Delete, are not for what is selected here. -->
  <div class="tree" data-own-keys @dragend="state.dragged = state.mark = undefined">
    <div v-if="mayEdit" class="new">
      <button type="button" class="quiet" @click="tree.begin({ do: 'add', what: 'flow' })">+ Flow</button>
      <button type="button" class="quiet" @click="tree.begin({ do: 'add', what: 'folder' })">+ Folder</button>
      <SmallMenu label="More for all flows">
        <button type="button" class="quiet" @click="chooseFile()">Import …</button>
        <button type="button" class="quiet" @click="emit('export', { what: 'everything' })">Export everything …</button>
      </SmallMenu>
      <input ref="files" type="file" accept=".json,application/json" hidden aria-label="File to import" @change="read" />
    </div>
    <TreeNameField v-if="state.action?.do === 'add' && state.action.inside === undefined" :key="state.action.what" :label="state.action.what === 'flow' ? 'Name of the new flow' : 'Name of the new folder'" button="Create" :is-busy="state.isBusy" @done="(name) => add((state.action as { what: 'flow' | 'folder' }).what, name)" @cancel="tree.begin(undefined)" />
    <p v-if="state.problem" class="problem" role="alert">{{ state.problem }}</p>
    <p v-if="!flows.isLoaded.value">Loading …</p>
    <p v-else-if="isEmpty">There are no flows yet. A flow links the things in your home, such as a switch to a lamp, and decides what happens in between.</p>
    <p v-else-if="shown.length === 0">None found</p>
    <FlowTreeItems v-else :items="shown" :tree="tree" :selected="selected" :may-edit="mayEdit" :depth="0" @open="(flow) => emit('open', flow)" @removed="(flow) => emit('removed', flow)" @add="add" @export="(choice) => emit('export', choice)" @import="chooseFile" />
  </div>
</template>

<style scoped>
.tree {
  display: grid;
  gap: 0.3rem;
  grid-template-columns: minmax(0, 1fr);
}

.new {
  display: flex;
  gap: 0.25rem;
  position: relative;
}

.new > details {
  margin-left: auto;
}

.new > button {
  color: var(--f1-accent);
}

p {
  color: var(--f1-quiet);
  font-size: 0.85rem;
  margin: 0.2rem 0.4rem;
}

.problem {
  color: var(--f1-bad);
}
</style>

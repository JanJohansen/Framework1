<script setup lang="ts">
/** The items of the tree on one level. A folder shows those in it in the same way. An item is moved by dragging it, or from its menu. */
import type { ExportChoice } from "../types/export-file.ts";
import { isFolder, keyOfItem, type FlowTree, type TreeItem } from "../types/flow-tree.ts";
import TreeItemMenu from "./TreeItemMenu.vue";
import TreeNameField from "./TreeNameField.vue";
import type { FlowTreeState } from "./use-flow-tree.ts";

const { tree } = defineProps<{ items: FlowTree; tree: FlowTreeState; selected: string | undefined; mayEdit: boolean; depth: number }>();
const emit = defineEmits<{ open: [flow: string]; removed: [flow: string]; add: [what: "flow" | "folder", name: string, inside: string]; export: [choice: ExportChoice]; /** Into this folder. */ import: [folder: string] }>();
const { state } = tree;

const flowOf = (item: TreeItem) => (isFolder(item) ? undefined : tree.flows.byId.value.get(item.flow));
const nameOf = (item: TreeItem) => (isFolder(item) ? item.name : (flowOf(item)?.name ?? item.flow));
const doing = (item: TreeItem) => (state.action && state.action.do !== "add" && state.action.key === keyOfItem(item) ? state.action.do : undefined);
const adding = (item: TreeItem) => (state.action?.do === "add" && state.action.inside === keyOfItem(item) ? state.action.what : undefined);
function hintOf(item: TreeItem): string {
  const flow = flowOf(item);
  return flow ? [`${flow.name}: ${flow.status}`, flow.problem, flow.hasDraft && "Has changes that are not deployed"].filter(Boolean).join("\n") : nameOf(item);
}

function choose(item: TreeItem) {
  if (isFolder(item)) tree.setOpen(item.folder, !tree.isOpen(item.folder));
  else emit("open", item.flow);
}
async function remove(key: string) {
  if ((await tree.remove(key)) !== undefined) emit("removed", key);
}

function drag(event: DragEvent, item: TreeItem) {
  event.dataTransfer!.setData("application/x-f1-tree", keyOfItem(item));
  event.dataTransfer!.effectAllowed = "move";
  state.dragged = keyOfItem(item);
}
/** The middle of a folder means inside it, and the edges of everything mean above and below. */
function aim(event: DragEvent, item: TreeItem) {
  if (state.dragged === undefined) return;
  const { top, height } = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const part = (event.clientY - top) / height;
  const side = isFolder(item) ? (part < 0.25 ? "above" : part > 0.75 && !tree.isOpen(item.folder) ? "below" : "inside") : part < 0.5 ? "above" : "below";
  if (tree.aim({ key: keyOfItem(item), side })) event.preventDefault();
}
</script>

<template>
  <ul :aria-label="depth === 0 ? 'Flows' : undefined">
    <li v-for="item in items" :key="keyOfItem(item)" :data-item="keyOfItem(item)">
      <TreeNameField v-if="doing(item) === 'rename'" :label="`New name of ${nameOf(item)}`" button="Rename" :value="nameOf(item)" :is-busy="state.isBusy" @done="(name) => tree.rename(keyOfItem(item), name)" @cancel="tree.begin(undefined)" />
      <div
        v-else
        class="row"
        :class="[state.mark?.key === keyOfItem(item) && state.mark.side, { selected: keyOfItem(item) === selected, dragged: state.dragged === keyOfItem(item), disabled: flowOf(item)?.isDisabled }]"
        :style="{ paddingLeft: `${depth * 0.9}rem` }"
        :draggable="mayEdit"
        @dragstart.stop="(event) => drag(event, item)"
        @dragover="(event) => aim(event, item)"
        @dragleave="tree.aim(undefined)"
        @drop.prevent="tree.drop()"
      >
        <button type="button" class="quiet name" :title="hintOf(item)" :aria-expanded="isFolder(item) ? tree.isOpen(item.folder) : undefined" :aria-current="keyOfItem(item) === selected ? 'page' : undefined" @click="choose(item)">
          <span v-if="isFolder(item)" class="chevron" :class="{ open: tree.isOpen(item.folder) }" aria-hidden="true">▸</span>
          <span v-else class="dot" :class="flowOf(item)?.status.toLowerCase().replace(' ', '-')" role="img" :aria-label="flowOf(item)?.status"></span>
          <span class="text" :class="{ folder: isFolder(item) }">{{ nameOf(item) }}</span>
          <small v-if="flowOf(item)?.isDisabled">Disabled</small>
          <small v-else-if="flowOf(item)?.hasDraft" class="changed">Changed</small>
        </button>
        <button v-if="mayEdit && flowOf(item) && flowOf(item)!.status !== 'Not deployed'" type="button" class="quiet icon" :disabled="state.isBusy" :aria-label="`${flowOf(item)!.isDisabled ? 'Enable' : 'Disable'} ${nameOf(item)}`" :title="flowOf(item)!.isDisabled ? 'Enable the flow' : 'Disable the flow, so that it does nothing until it is enabled again'" @click="tree.setDisabled(keyOfItem(item), !flowOf(item)!.isDisabled)">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="flowOf(item)!.isDisabled ? 'M7 5l12 7-12 7z' : 'M8 5v14M16 5v14'" /></svg>
        </button>
        <TreeItemMenu v-if="mayEdit" :name="nameOf(item)" :is-folder="isFolder(item)" :can-go-up="tree.canStep(keyOfItem(item), 'up')" :can-go-down="tree.canStep(keyOfItem(item), 'down')" @step="(step) => tree.step(keyOfItem(item), step)" @import="emit('import', keyOfItem(item))" @export="emit('export', isFolder(item) ? { what: 'folder', folder: item.folder } : { what: 'flow', flow: item.flow })" @begin="(action) => (action === 'remove' && isFolder(item) ? remove(item.folder) : tree.begin(action === 'flow' || action === 'folder' ? { do: 'add', what: action, inside: keyOfItem(item) } : { do: action, key: keyOfItem(item) }))" />
      </div>
      <div v-if="doing(item) === 'remove'" class="asking" role="group" :aria-label="`Remove ${nameOf(item)}`">
        <p>Remove the flow and everything that it makes? This cannot be undone.</p>
        <button type="button" class="danger" :disabled="state.isBusy" @click="remove(keyOfItem(item))">Remove it</button>
        <button type="button" @click="tree.begin(undefined)">Keep it</button>
      </div>
      <TreeNameField v-if="adding(item)" :key="adding(item)" :label="adding(item) === 'flow' ? 'Name of the new flow' : 'Name of the new folder'" button="Create" :is-busy="state.isBusy" @done="(name) => emit('add', adding(item)!, name, keyOfItem(item))" @cancel="tree.begin(undefined)" />
      <template v-if="isFolder(item) && tree.isOpen(item.folder)">
        <FlowTreeItems v-if="item.items.length > 0" :items="item.items" :tree="tree" :selected="selected" :may-edit="mayEdit" :depth="depth + 1" @open="(flow) => emit('open', flow)" @removed="(flow) => emit('removed', flow)" @add="(what, name, inside) => emit('add', what, name, inside)" @export="(choice) => emit('export', choice)" @import="(folder) => emit('import', folder)" />
        <p v-else-if="!adding(item)" class="nothing" :style="{ paddingLeft: `${(depth + 1) * 0.9 + 1.4}rem` }">Nothing in it yet</p>
      </template>
    </li>
  </ul>
</template>

<style scoped>
ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.row {
  align-items: center;
  border-radius: var(--f1-radius);
  display: flex;
  position: relative;
}

.row:hover {
  background: var(--f1-raised);
}

.selected {
  background: var(--f1-selected);
}

.dragged {
  opacity: 0.4;
}

.name {
  align-items: center;
  display: flex;
  flex: 1;
  gap: 0.5rem;
  min-width: 0;
  padding: 0.1rem 0.2rem 0.1rem 0.4rem;
  text-align: left;
}

/* The whole row shows that the mouse is over it. */
.name:hover {
  background: none;
}

.text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder {
  font-weight: 600;
}

.disabled .text {
  color: var(--f1-quiet);
}

.chevron {
  color: var(--f1-quiet);
  flex: none;
  text-align: center;
  transition: rotate 0.1s;
  width: 0.8rem;
}

.open {
  rotate: 90deg;
}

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

/* Where the item that is dragged would come. */
.above::before,
.below::before {
  background: var(--f1-accent);
  content: "";
  height: 2px;
  inset: -1px 0 auto;
  position: absolute;
}

.below::before {
  inset: auto 0 -1px;
}

.inside {
  outline: 2px solid var(--f1-accent);
  outline-offset: -2px;
}

.asking {
  border-left: 2px solid var(--f1-bad);
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0.3rem 0.4rem;
  padding-left: 0.6rem;
}

.asking p {
  flex-basis: 100%;
  font-size: 0.85rem;
  margin: 0;
}

.danger {
  border-color: var(--f1-bad);
  color: var(--f1-bad);
}

.nothing {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0;
}
</style>

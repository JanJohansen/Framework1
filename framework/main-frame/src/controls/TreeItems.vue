<script setup lang="ts">
/** The entries of the tree on one level. A folder shows those in it in the same way. An entry is moved by dragging it, or from its menu. */
import type { VNode } from "vue";
import { TemplateSlot, type TreeEntry } from "@f1/sdk/vue";
import SmallMenu from "./SmallMenu.vue";
import TreeNameField from "./TreeNameField.vue";
import type { TreeState } from "./use-tree.ts";

type Content = (data: any) => VNode[];
const { tree } = defineProps<{
  entries: readonly TreeEntry[];
  tree: TreeState;
  /** What the plugin adds to each entry, see `TreeControl` in the SDK. */
  slots: { mark?: Content; badges?: Content; buttons?: Content; menu?: Content };
  plugin: string;
  label: string;
  leaf: string;
  canAdd: boolean;
  removeQuestion: string;
  selected?: string;
  mayEdit?: boolean;
  depth: number;
}>();
const emit = defineEmits<{ open: [key: string] }>();
const { state } = tree;

const doing = ({ key }: TreeEntry) => (state.action && state.action.do !== "add" && state.action.key === key ? state.action.do : undefined);
const adding = ({ key }: TreeEntry) => (state.action?.do === "add" && state.action.inside === key ? state.action.what : undefined);

function choose({ key, items }: TreeEntry) {
  if (items) tree.setOpen(key, !tree.isOpen(key));
  else emit("open", key);
}
/** Removing a folder loses nothing, so there is no question about it. */
const beginRemoving = ({ key, items }: TreeEntry) => (items ? tree.remove(key) : tree.begin({ do: "remove", key }));

function drag(event: DragEvent, key: string) {
  event.dataTransfer!.setData("application/x-f1-tree", key);
  event.dataTransfer!.effectAllowed = "move";
  state.dragged = key;
}
/** The middle of a folder means inside it, and the edges of everything mean above and below. */
function aim(event: DragEvent, { key, items }: TreeEntry) {
  if (state.dragged === undefined) return;
  const { top, height } = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const part = (event.clientY - top) / height;
  const side = items ? (part < 0.25 ? "above" : part > 0.75 && !tree.isOpen(key) ? "below" : "inside") : part < 0.5 ? "above" : "below";
  if (tree.aim({ key, side })) event.preventDefault();
}
</script>

<template>
  <ul :aria-label="depth === 0 ? label : undefined">
    <li v-for="entry in entries" :key="entry.key" :data-item="entry.key">
      <TreeNameField v-if="doing(entry) === 'rename'" :label="`New name of ${entry.name}`" button="Rename" :value="entry.name" :is-busy="state.isBusy" @done="(name) => tree.rename(entry.key, name)" @cancel="tree.begin(undefined)" />
      <div
        v-else
        class="row"
        :class="[state.mark?.key === entry.key && state.mark.side, { selected: entry.key === selected, dragged: state.dragged === entry.key, disabled: entry.isDisabled }]"
        :style="{ paddingLeft: `${depth * 0.9}rem` }"
        :draggable="mayEdit"
        @dragstart.stop="(event) => drag(event, entry.key)"
        @dragover="(event) => aim(event, entry)"
        @dragleave="tree.aim(undefined)"
        @drop.prevent="tree.drop()"
      >
        <button type="button" class="quiet name" :title="entry.hint ?? entry.name" :aria-expanded="entry.items ? tree.isOpen(entry.key) : undefined" :aria-current="entry.key === selected ? 'page' : undefined" @click="choose(entry)">
          <span v-if="entry.items" class="chevron" :class="{ open: tree.isOpen(entry.key) }" aria-hidden="true">▸</span>
          <TemplateSlot v-else-if="slots.mark" as="span" class="theirs" data-frame :data-plugin="plugin" :content="slots.mark" :data="{ key: entry.key }" />
          <span class="text" :class="{ folder: entry.items }">{{ entry.name }}</span>
          <TemplateSlot v-if="!entry.items && slots.badges" as="span" class="theirs" data-frame :data-plugin="plugin" :content="slots.badges" :data="{ key: entry.key }" />
        </button>
        <TemplateSlot v-if="mayEdit && !entry.items && slots.buttons" as="span" class="theirs" data-frame :data-plugin="plugin" :content="slots.buttons" :data="{ key: entry.key, isBusy: state.isBusy, run: tree.run }" />
        <SmallMenu v-if="mayEdit" :label="`More for ${entry.name}`">
          <template v-if="entry.items">
            <button v-if="canAdd" type="button" class="quiet" @click="tree.begin({ do: 'add', what: 'leaf', inside: entry.key })">New {{ leaf }}</button>
            <button type="button" class="quiet" @click="tree.begin({ do: 'add', what: 'folder', inside: entry.key })">New folder</button>
          </template>
          <button type="button" class="quiet" @click="tree.begin({ do: 'rename', key: entry.key })">Rename</button>
          <button type="button" class="quiet" :disabled="!tree.canStep(entry.key, 'up')" @click="tree.step(entry.key, 'up')">Move up</button>
          <button type="button" class="quiet" :disabled="!tree.canStep(entry.key, 'down')" @click="tree.step(entry.key, 'down')">Move down</button>
          <TemplateSlot v-if="slots.menu" as="div" class="theirs" data-frame :data-plugin="plugin" :content="slots.menu" :data="{ key: entry.key, isFolder: entry.items !== undefined, open: () => tree.setOpen(entry.key, true) }" />
          <button type="button" class="quiet" :title="entry.items ? 'What is in it stays' : undefined" @click="beginRemoving(entry)">{{ entry.items ? "Remove the folder" : "Remove …" }}</button>
        </SmallMenu>
      </div>
      <div v-if="doing(entry) === 'remove'" class="asking" role="group" :aria-label="`Remove ${entry.name}`">
        <p>{{ removeQuestion }}</p>
        <button type="button" class="danger" :disabled="state.isBusy" @click="tree.remove(entry.key)">Remove it</button>
        <button type="button" @click="tree.begin(undefined)">Keep it</button>
      </div>
      <TreeNameField v-if="adding(entry)" :key="adding(entry)" :label="`Name of the new ${adding(entry) === 'leaf' ? leaf : 'folder'}`" button="Create" :is-busy="state.isBusy" @done="(name) => tree.add(adding(entry)!, name, entry.key)" @cancel="tree.begin(undefined)" />
      <template v-if="entry.items && tree.isOpen(entry.key)">
        <TreeItems v-if="entry.items.length > 0" v-bind="$props" :entries="entry.items" :depth="depth + 1" @open="(key) => emit('open', key)" />
        <p v-else-if="!adding(entry)" class="nothing" :style="{ paddingLeft: `${(depth + 1) * 0.9 + 1.4}rem` }">Nothing in it yet</p>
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
  gap: calc(var(--f1-step) * 2);
  min-width: 0;
  padding: calc(var(--f1-step) * 0.5) var(--f1-step) calc(var(--f1-step) * 0.5) calc(var(--f1-step) * 1.5);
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

/* What the plugin shows in it. The element is only there to say whose the styles are. */
.theirs {
  display: contents;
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
  gap: calc(var(--f1-step) * 1.5);
  margin: var(--f1-step) calc(var(--f1-step) * 1.5);
  padding-left: calc(var(--f1-step) * 2.5);
}

.asking p {
  flex-basis: 100%;
  font-size: var(--f1-text-normal);
  margin: 0;
}

.nothing {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  margin: 0;
}
</style>

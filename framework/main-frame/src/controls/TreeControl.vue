<script setup lang="ts">
/**
 * What the page provides for `TreeControl` of the SDK: a tree of folders with what a plugin has in it, such as flows or saved views. Something new comes at the top
 * level here, and in a folder from its menu.
 */
import { computed, type VNode } from "vue";
import { TemplateSlot, usePluginName, type TreeActions, type TreeEntry } from "@f1/sdk/vue";
import SmallMenu from "./SmallMenu.vue";
import TreeItems from "./TreeItems.vue";
import TreeNameField from "./TreeNameField.vue";
import { useTree } from "./use-tree.ts";

const { entries, leaf, actions, search = "" } = defineProps<{
  label: string;
  leaf: string;
  entries: readonly TreeEntry[];
  actions: TreeActions;
  removeQuestion: string;
  emptyText: string;
  isLoaded?: boolean;
  search?: string;
  selected?: string;
  mayEdit?: boolean;
}>();
const emit = defineEmits<{ open: [key: string] }>();
const slots = defineSlots<{ mark?: (data: any) => VNode[]; badges?: (data: any) => VNode[]; buttons?: (data: any) => VNode[]; menu?: (data: any) => VNode[]; more?: (data: any) => VNode[] }>();
const plugin = usePluginName() ?? "page";
const tree = useTree({ plugin, entries: () => entries, search: () => search, actions: () => actions });
const { shown, state } = tree;
/** What is being made at the top, or nothing. */
const adding = computed(() => (state.action?.do === "add" && state.action.inside === undefined ? state.action.what : undefined));
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
</script>

<template>
  <!-- The keys of a drawing beside it, such as Delete, are not for what is selected here. -->
  <div class="tree" data-frame data-own-keys @dragend="state.dragged = state.mark = undefined">
    <div v-if="mayEdit" class="new">
      <button v-if="actions.add" type="button" class="quiet" @click="tree.begin({ do: 'add', what: 'leaf' })">+ {{ capital(leaf) }}</button>
      <button type="button" class="quiet" @click="tree.begin({ do: 'add', what: 'folder' })">+ Folder</button>
      <SmallMenu v-if="slots.more" :label="`More for all ${label.toLowerCase()}`"><TemplateSlot as="div" class="theirs" data-frame :data-plugin="plugin" :content="slots.more" /></SmallMenu>
    </div>
    <TreeNameField v-if="adding" :key="adding" :label="`Name of the new ${adding === 'leaf' ? leaf : 'folder'}`" button="Create" :is-busy="state.isBusy" @done="(name) => tree.add(adding!, name)" @cancel="tree.begin(undefined)" />
    <p v-if="state.problem" class="problem" role="alert">{{ state.problem }}</p>
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="entries.length === 0">{{ emptyText }}</p>
    <p v-else-if="shown.length === 0">None found</p>
    <TreeItems v-else :entries="shown" :tree="tree" :slots="slots" :plugin="plugin" :label="label" :leaf="leaf" :can-add="actions.add !== undefined" :remove-question="removeQuestion" :selected="selected" :may-edit="mayEdit" :depth="0" @open="(key) => emit('open', key)" />
  </div>
</template>

<style scoped>
.tree {
  display: grid;
  gap: var(--f1-step);
  grid-template-columns: minmax(0, 1fr);
}

.new {
  display: flex;
  gap: var(--f1-step);
  position: relative;
}

.new > details {
  margin-left: auto;
}

.new > button {
  color: var(--f1-accent);
}

.theirs {
  display: contents;
}

p {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  margin: var(--f1-step) calc(var(--f1-step) * 1.5);
}

.problem {
  color: var(--f1-bad);
}
</style>

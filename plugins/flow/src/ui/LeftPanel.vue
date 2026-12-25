<script setup lang="ts">
/** The panel on the left, with a tab for the flows and one each for the blocks and the objects that can be put in the open flow. Each has its own search. */
import { computed, nextTick, reactive } from "vue";
import type { Scope } from "@f1/sdk";
import type { ExportChoice } from "../types/export-file.ts";
import { blockTypes } from "../types/block-types.ts";
import FlowTree from "./FlowTree.vue";
import ObjectPalette from "./ObjectPalette.vue";
import { blockGroups } from "./palette.ts";
import PaletteGroups from "./PaletteGroups.vue";
import type { Editor } from "./use-editor.ts";
import type { Flows } from "./use-flows.ts";
import type { ScriptTypes } from "./use-script-types.ts";

const { flows, types, mayEdit } = defineProps<{ f1: Scope; flows: Flows; types: ScriptTypes; editor: Editor | undefined; selected: string | undefined; mayEdit: boolean }>();
const emit = defineEmits<{ open: [flow: string]; removed: [flow: string]; export: [choice: ExportChoice]; import: [text: string, inside?: string] }>();
const tabs = { flows: "Flows", blocks: "Blocks", objects: "Objects" } as const;
type Tab = keyof typeof tabs;
const chosen = defineModel<Tab>("tab", { required: true });
/** Whoever can only look has nothing to put in the drawing. */
const tab = computed<Tab>(() => (mayEdit ? chosen.value : "flows"));
const searches = reactive<Record<Tab, string>>({ flows: "", blocks: "", objects: "" });

/** The arrow keys go from tab to tab, as everywhere. */
async function step(event: KeyboardEvent) {
  const distance = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (distance === undefined) return;
  event.stopPropagation();
  const all = Object.keys(tabs) as Tab[];
  chosen.value = all[(all.indexOf(tab.value) + distance + all.length) % all.length]!;
  const list = event.currentTarget as HTMLElement;
  await nextTick();
  list.querySelector<HTMLElement>("[aria-selected=true]")?.focus();
}
</script>

<template>
  <div class="left-panel">
    <div class="top">
      <div v-if="mayEdit" class="tabs" role="tablist" aria-label="What is listed" @keydown="step">
        <button v-for="(title, name) in tabs" :key="name" type="button" role="tab" class="quiet" :aria-selected="tab === name" :tabindex="tab === name ? 0 : -1" @click="chosen = name">{{ title }}</button>
      </div>
      <input v-model="searches[tab]" type="search" :placeholder="`Search ${tab}`" :aria-label="`Search ${tab}`" />
    </div>
    <div class="list" role="tabpanel" :aria-label="tabs[tab]">
      <FlowTree v-if="tab === 'flows'" :f1="f1" :flows="flows" :search="searches.flows" :selected="selected" :may-edit="mayEdit" @open="(flow) => emit('open', flow)" @removed="(flow) => emit('removed', flow)" @export="(choice) => emit('export', choice)" @import="(text, inside) => emit('import', text, inside)" />
      <PaletteGroups v-else-if="tab === 'blocks'" :groups="blockGroups([...blockTypes, ...types.blocks.value], searches.blocks)" name="blocks" :starts-open="true" has-toggle-all :is-searching="searches.blocks.trim() !== ''" :editor="editor" @show-type="(slug) => (types.shown.value = slug)" />
      <ObjectPalette v-else :f1="f1" :search="searches.objects" :editor="editor" />
      <p v-if="tab !== 'flows' && !editor" class="hint">Open a flow to put them in it</p>
    </div>
  </div>
</template>

<style scoped>
.left-panel,
.top,
.list {
  display: grid;
  gap: 0.6rem;
  grid-template-columns: minmax(0, 1fr);
}

.list {
  gap: 0.15rem;
}

/* It stays while a long list is scrolled, and covers the edge that the panel has around it. */
.top {
  background: var(--f1-surface);
  margin-top: -0.75rem;
  padding-top: 0.75rem;
  position: sticky;
  top: -0.75rem;
  z-index: 1;
}

.tabs {
  border-bottom: 1px solid var(--f1-line);
  display: flex;
}

.tabs button {
  border-radius: var(--f1-radius) var(--f1-radius) 0 0;
  box-shadow: none;
  color: var(--f1-quiet);
  flex: 1;
  padding: 0.2rem 0.3rem;
}

.tabs [aria-selected="true"] {
  box-shadow: inset 0 -2px var(--f1-accent);
  color: var(--f1-text);
  font-weight: 600;
}

input {
  width: 100%;
}

.hint {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0.5rem 0.4rem;
}
</style>

<script setup lang="ts">
/** The panel on the left, with a tab for the flows and one each for the blocks and the objects that can be put in the open flow. Each has its own search. */
import { computed, reactive } from "vue";
import { NewNodeTemplate } from "@f1/flow-sdk";
import type { Scope } from "@f1/sdk";
import { provideTemplateInside, TabsControl, useFills } from "@f1/sdk/vue";
import type { ExportChoice } from "../types/export-file.ts";
import { blockTypes } from "../types/block-types.ts";
import FlowTree from "./FlowTree.vue";
import { newNodes } from "./new-nodes.ts";
import NewNode from "./NewNode.vue";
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
/** Whoever can only look has nothing to put in the flow graph. */
const tab = computed<Tab>(() => (mayEdit ? chosen.value : "flows"));
provideTemplateInside(NewNodeTemplate, NewNode);
const makers = useFills(NewNodeTemplate);
const searches = reactive<Record<Tab, string>>({ flows: "", blocks: "", objects: "" });
</script>

<template>
  <div class="left-panel">
    <div class="top">
      <TabsControl v-if="mayEdit" v-model="chosen" label="What is listed" :tabs="Object.entries(tabs).map(([value, name]) => ({ value, name }))" />
      <input v-model="searches[tab]" type="search" :placeholder="`Search ${tab}`" :aria-label="`Search ${tab}`" />
    </div>
    <div class="list" role="tabpanel" :aria-label="tabs[tab]">
      <FlowTree v-if="tab === 'flows'" :f1="f1" :flows="flows" :search="searches.flows" :selected="selected" :may-edit="mayEdit" @open="(flow) => emit('open', flow)" @removed="(flow) => emit('removed', flow)" @export="(choice) => emit('export', choice)" @import="(text, inside) => emit('import', text, inside)" />
      <PaletteGroups v-else-if="tab === 'blocks'" :groups="blockGroups([...blockTypes, ...types.blocks.value], searches.blocks, newNodes.values())" name="blocks" :starts-open="true" has-toggle-all :is-searching="searches.blocks.trim() !== ''" :editor="editor" @show-type="(slug) => (types.shown.value = slug)" />
      <ObjectPalette v-else :f1="f1" :search="searches.objects" :editor="editor" />
      <!-- What other plugins make. They only tell the list about themselves, also while another tab is open, so that they are there at once. -->
      <div v-if="mayEdit" hidden><component :is="component" v-for="{ component, plugin, title, type } in makers" :key="`${plugin} ${type} ${title}`" /></div>
      <p v-if="tab !== 'flows' && !editor" class="hint">Open a flow to put them in it</p>
    </div>
  </div>
</template>

<style scoped>
.left-panel,
.top,
.list {
  display: grid;
  gap: calc(var(--f1-step) * 2.5);
  grid-template-columns: minmax(0, 1fr);
}

.list {
  gap: calc(var(--f1-step) * 0.5);
}

/* It stays while a long list is scrolled, and covers the edge that the panel has around it. */
.top {
  background: var(--f1-surface);
  margin-top: calc(var(--f1-step) * -3);
  padding-top: calc(var(--f1-step) * 3);
  position: sticky;
  top: -0.75rem;
  z-index: 1;
}

input {
  width: 100%;
}

.hint {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  margin: calc(var(--f1-step) * 2) calc(var(--f1-step) * 1.5);
}
</style>

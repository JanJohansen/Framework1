<script setup lang="ts">
/** Groups of what can be put in the flow graph. Each entry is dragged into the flow graph, or clicked. While something is searched for, all groups are open. */
import { computed } from "vue";
import NodeIcon from "./NodeIcon.vue";
import type { PaletteEntry, PaletteGroup } from "./palette.ts";
import { useRemembered } from "./remembered.ts";
import type { Editor } from "./use-editor.ts";

const { groups, name, startsOpen, isSearching, hasToggleAll, editor } = defineProps<{
  groups: readonly PaletteGroup[];
  /** What the browser remembers the open groups under. */
  name: string;
  startsOpen: boolean;
  isSearching: boolean;
  /** Whether there is a button that collapses and expands all groups. */
  hasToggleAll?: boolean;
  /** Missing while no flow is open. */
  editor: Editor | undefined;
}>();
const emit = defineEmits<{ /** The user wants to see a script type itself. */ showType: [slug: string] }>();
/** How many entries are drawn in a group, since thousands would be slow. */
const most = 200;

/** Those that the user has opened or closed, by their titles. */
const chosen = useRemembered<Record<string, boolean>>(`groups.${name}`, {});
const isOpen = (title: string) => title === "" || isSearching || (chosen.value[title] ?? startsOpen);
/** As long as one is open, the button collapses them. */
const isAnyOpen = computed(() => groups.some(({ title }) => isOpen(title)));
function toggleAll() {
  const open = !isAnyOpen.value;
  chosen.value = { ...chosen.value, ...Object.fromEntries(groups.map(({ title }) => [title, open])) };
}

function drag(event: DragEvent, { node, makes }: PaletteEntry) {
  event.dataTransfer!.setData("application/x-f1-node", JSON.stringify(node ?? { makes }));
  event.dataTransfer!.effectAllowed = "copy";
}
function add({ node, makes }: PaletteEntry) {
  if (node) editor?.add(node);
  else if (makes !== undefined) void editor?.addMade(makes);
}
</script>

<template>
  <p v-if="groups.length === 0">None found</p>
  <button v-if="hasToggleAll && groups.length > 0" type="button" class="quiet all" :disabled="isSearching" @click="toggleAll">{{ isAnyOpen ? "Collapse all" : "Expand all" }}</button>
  <section v-for="{ title, entries } in groups" :key="title" :aria-label="title || 'All'">
    <button v-if="title" type="button" class="quiet group" :aria-expanded="isOpen(title)" :disabled="isSearching" @click="chosen = { ...chosen, [title]: !isOpen(title) }">
      <span class="chevron" aria-hidden="true">▸</span><span class="title">{{ title }}</span><small>{{ entries.length }}</small>
    </button>
    <template v-if="isOpen(title)">
      <div v-for="entry in entries.slice(0, most)" :key="entry.key" class="line">
      <button type="button" class="quiet entry" :class="{ inside: title }" draggable="true" :disabled="!editor?.canEdit.value" :title="entry.description" @dragstart="(event) => drag(event, entry)" @click="add(entry)">
        <NodeIcon :type="entry.type" :picture="entry.picture" />
        <span class="title">{{ entry.title }}</span>
        <small v-if="entry.detail">{{ entry.detail }}</small>
      </button>
      <button v-if="entry.scriptType" type="button" class="quiet type" :aria-label="`About the type ${entry.title}`" title="Its name and category, and where it is used" @click="emit('showType', entry.scriptType)"><span aria-hidden="true">⋯</span></button>
      </div>
      <p v-if="entries.length > most">And {{ entries.length - most }} more. Search to find them</p>
    </template>
  </section>
</template>

<style scoped>
section {
  display: grid;
  /* A long name would otherwise make it wider than the panel. */
  grid-template-columns: minmax(0, 1fr);
}

.group,
.entry {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  padding: calc(var(--f1-step) * 0.5) calc(var(--f1-step) * 1.5);
  text-align: left;
  width: 100%;
}

.all {
  color: var(--f1-accent);
  justify-self: start;
}

.group {
  font-weight: 600;
  /* It is open while one searches, which does not make it less readable. */
  opacity: 1;
}

.entry {
  cursor: grab;
  flex: 1;
  min-width: 0;
}

.line {
  display: flex;
}

.type {
  color: var(--f1-quiet);
  flex: none;
  min-width: var(--f1-control);
  padding: 0;
}

.inside {
  padding-left: calc(var(--f1-step) * 5);
}

.entry svg {
  color: var(--f1-accent);
  flex: none;
}

.chevron {
  color: var(--f1-quiet);
  flex: none;
  transition: rotate 0.1s;
  width: 0.8rem;
}

[aria-expanded="true"] > .chevron {
  rotate: 90deg;
}

.title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

small,
p {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

small {
  flex: none;
  font-weight: 400;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

p {
  margin: var(--f1-step) calc(var(--f1-step) * 1.5);
}
</style>

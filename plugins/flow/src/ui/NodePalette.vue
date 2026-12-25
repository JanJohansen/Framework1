<script setup lang="ts">
/** What can be put in the drawing: the nodes that come with F1, and every object with something to link. Each is dragged into the drawing, or clicked. */
import { computed, ref } from "vue";
import { flowTypes } from "../types/flow-types.ts";
import { nodeTypes } from "../types/node-types.ts";
import type { NewNode } from "./edit-drawing.ts";
import NodeIcon from "./NodeIcon.vue";
import type { Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();
/** How many objects are listed before the user has to search. */
const most = 60;
/** What F1 needs for itself, and what flows are made of. */
const notListed = ["type@1", "value-type@1", "client@1", "plugin@1", "recording-policy@1", "history@1", "link@1", flowTypes.flow, flowTypes.engine];

const search = ref("");
const objects = editor.f1.subscribe({ online: [true, false] });
/** The objects can come one by one at first, and are sorted once they are all there. */
const isLoaded = ref(false);
objects.ready.then(() => (isLoaded.value = true));
const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

interface Entry {
  readonly key: string;
  readonly title: string;
  readonly detail: string;
  readonly type?: string;
  readonly node: NewNode;
}

const words = computed(() => search.value.toLowerCase().split(/\s+/).filter(Boolean));
const isFound = ({ key, title, detail }: Entry) => words.value.every((word) => `${key} ${title} ${detail}`.toLowerCase().includes(word));
const ready = computed(() =>
  nodeTypes.map(({ name, title, description, startsWith = {} }): Entry => ({ key: name, title, detail: description, type: name, node: { x: 0, y: 0, type: name, settings: startsWith } })).filter(isFound),
);
const found = computed(() =>
  Object.values(isLoaded.value ? objects.data : {})
    .filter(({ type, id }) => !type.some((name) => notListed.includes(name)) && !id.startsWith(`${editor.flowId}/`))
    .map(({ id, name = id, tags, userTags }): Entry => ({ key: id, title: name, detail: (userTags?.room ?? tags?.room ?? []).join(", "), node: { x: 0, y: 0, object: id, name } }))
    .filter(isFound)
    .sort((first, second) => compare(first.title, second.title) || compare(first.key, second.key)),
);

function drag(event: DragEvent, { node }: Entry) {
  event.dataTransfer!.setData("application/x-f1-node", JSON.stringify(node));
  event.dataTransfer!.effectAllowed = "copy";
}
</script>

<template>
  <div class="palette">
    <input v-model="search" type="search" placeholder="Search nodes and objects" aria-label="Search nodes and objects" />
    <section v-for="{ title, entries, count } in [{ title: 'Nodes', entries: ready, count: ready.length }, { title: 'Objects', entries: found.slice(0, most), count: found.length }]" :key="title" :aria-label="title">
      <h2>{{ title }}</h2>
      <p v-if="count === 0">None found</p>
      <button v-for="entry in entries" :key="entry.key" type="button" class="quiet entry" draggable="true" :disabled="!editor.canEdit.value" :title="entry.detail || entry.key" @dragstart="(event) => drag(event, entry)" @click="editor.add(entry.node)">
        <NodeIcon :type="entry.type" />
        <span class="title">{{ entry.title }}</span>
        <small v-if="entry.type === undefined && entry.detail">{{ entry.detail }}</small>
      </button>
      <p v-if="count > entries.length">And {{ count - entries.length }} more. Search to find them</p>
    </section>
  </div>
</template>

<style scoped>
.palette {
  display: grid;
  gap: 0.25rem;
  /* A long name would otherwise make it wider than the panel. */
  grid-template-columns: minmax(0, 1fr);
}

input {
  width: 100%;
}

h2 {
  margin: 0.9rem 0 0.2rem;
}

.entry {
  align-items: center;
  cursor: grab;
  display: flex;
  gap: 0.55rem;
  padding: 0.1rem 0.4rem;
  text-align: left;
  width: 100%;
}

.entry svg {
  color: var(--f1-accent);
  flex: none;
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
  font-size: 0.78rem;
}

small {
  flex: none;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

p {
  margin: 0.3rem 0.4rem;
}
</style>

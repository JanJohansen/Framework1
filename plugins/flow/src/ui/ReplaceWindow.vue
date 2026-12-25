<script setup lang="ts">
/** Chooses the object that comes in place of another one in the open flow, in a window over the page. The links follow. */
import { computed, ref } from "vue";
import { isBlock, type ObjectNode } from "../types/drawing.ts";
import { roomsOf } from "./candidates.ts";
import FlowWindow from "./FlowWindow.vue";
import { linkedPorts } from "./node-view.ts";
import ObjectPicker from "./ObjectPicker.vue";
import type { Replacement } from "./replace-object.ts";
import type { Editor } from "./use-editor.ts";
import { useObjectList } from "./use-object-list.ts";

const { node, editor } = defineProps<{ node: ObjectNode; editor: Editor }>();
const emit = defineEmits<{ close: [] }>();
const objects = useObjectList(editor.f1);

/** All nodes that show the same object. */
const same = computed(() => editor.drawing.value.nodes.filter((each) => !isBlock(each) && each.object === node.object).map(({ id }) => id));
const isEverywhere = ref(true);
const ids = computed(() => new Set(isEverywhere.value ? same.value : [node.id]));
const links = computed(() => editor.drawing.value.links.filter(({ from, to }) => ids.value.has(from.node) || ids.value.has(to.node)).length);
/** What it is here, or was where the flow was made. */
const wanted = computed(() => {
  const here = objects.all.data[node.object];
  const room = here ? roomsOf(here) : node.described?.room;
  return { type: here?.type ?? node.described?.type ?? [], name: node.name, ...(room && { room }) };
});
const hasPorts = computed(() => linkedPorts(editor.drawing.value, node.id).size > 0);

function choose(by: Replacement) {
  editor.replace(ids.value, by);
  emit("close");
}
</script>

<template>
  <FlowWindow :title="`Replace “${editor.views.value.get(node.id)?.title ?? node.object}”`" @close="emit('close')">
    <p>{{ hasPorts ? "Choose what comes in its place. The links of the node move to it, and undo takes it back" : "Choose what comes in its place" }}</p>
    <label v-if="same.length > 1"><input v-model="isEverywhere" type="checkbox" /> Replace it in all {{ same.length }} nodes that show it in this flow</label>
    <ObjectPicker :f1="editor.f1" :objects="objects" :wanted="wanted" :without="node.object" :links="links" :left-by="(definition) => editor.linksLeftBy(ids, definition)" @choose="choose" />
  </FlowWindow>
</template>

<style scoped>
p {
  color: var(--f1-quiet);
  font-size: 0.85rem;
  margin: 0;
}

label {
  align-items: center;
  display: flex;
  gap: 0.6rem;
}
</style>

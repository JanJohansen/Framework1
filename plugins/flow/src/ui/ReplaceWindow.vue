<script setup lang="ts">
/** Chooses the object that comes in place of another one in the open flow, and in the other flows if the user wants it, in a window over the page. The links follow. */
import { computed, ref } from "vue";
import { isBlock, type ObjectNode } from "../types/flow-graph.ts";
import { tagsOf } from "@f1/sdk";
import FlowWindow from "./FlowWindow.vue";
import { linkedPorts } from "./node-view.ts";
import ObjectPicker from "./ObjectPicker.vue";
import type { Replacement } from "./replace-object.ts";
import type { Editor } from "./use-editor.ts";
import { countText, listText } from "./texts.ts";
import type { Flows } from "./use-flows.ts";
import { useObjectList } from "./use-object-list.ts";
import { useOtherFlows } from "./use-other-flows.ts";

const { node, editor, flows } = defineProps<{ node: ObjectNode; editor: Editor; flows: Flows }>();
const emit = defineEmits<{ close: [] }>();
const objects = useObjectList(editor.f1);

/** All nodes that show the same object. */
const same = computed(() => editor.flowGraph.value.nodes.filter((each) => !isBlock(each) && each.object === node.object).map(({ id }) => id));
const isEverywhere = ref(true);
const ids = computed(() => new Set(isEverywhere.value ? same.value : [node.id]));
const links = computed(() => editor.flowGraph.value.links.filter(({ from, to }) => ids.value.has(from.node) || ids.value.has(to.node)).length);
const others = useOtherFlows(editor.f1, flows, editor.types, editor.flowId, node.object);
const { using, isReady } = others;
/** Whether it is replaced in the other flows too, which the user has to choose. */
const isInOthers = ref(false);
/** What it is here, or was where the flow was made. */
const wanted = computed(() => {
  const here = objects.all.data[node.object];
  const tags = here ? tagsOf(here) : node.described?.tags;
  return { type: here?.type ?? node.described?.type ?? [], name: node.name, ...(tags && { tags }) };
});
const hasPorts = computed(() => linkedPorts(editor.flowGraph.value, node.id).size > 0);

function choose(by: Replacement) {
  editor.replace(ids.value, by);
  if (isInOthers.value) void replaceInOthers(by);
  emit("close");
}
/** Goes on after the window has been closed, and then says how it went. */
async function replaceInOthers(by: Replacement) {
  const { changed, left, refused } = await others.replace(by);
  const said = [
    editor.notice.value,
    changed.length > 0 && `Also replaced in the ${changed.length === 1 ? "draft" : "drafts"} of ${listText(changed)}. Deploy ${changed.length === 1 ? "that flow" : "those flows"} too`,
    left > 0 && `${countText(left, "link")} found no port there`,
    ...refused.map(({ name, problem }) => `“${name}” was not changed: ${problem}`),
  ];
  editor.notice.value = said.filter(Boolean).join(". ");
}
</script>

<template>
  <FlowWindow :title="`Replace “${editor.views.value.get(node.id)?.title ?? node.object}”`" @close="emit('close')">
    <p>{{ hasPorts ? "Choose what comes in its place. The links of the node move to it, and undo takes it back" : "Choose what comes in its place" }}</p>
    <label v-if="same.length > 1"><input v-model="isEverywhere" type="checkbox" /> Replace it in all {{ same.length }} nodes that show it in this flow</label>
    <label v-if="using.length > 0" class="others">
      <input v-model="isInOthers" type="checkbox" :disabled="!isReady" />
      <span>Also in {{ countText(using.length, "other flow") }}<small>{{ using.map(({ name }) => name).join(", ") }}. They get it in their drafts, and undo here does not take it back there</small></span>
    </label>
    <ObjectPicker :f1="editor.f1" :objects="objects" :wanted="wanted" :without="node.object" :links="links + (isInOthers ? others.links.value : 0)" :left-by="(definition) => editor.linksLeftBy(ids, definition) + (isInOthers ? others.linksLeftBy(definition) : 0)" @choose="choose" />
  </FlowWindow>
</template>

<style scoped>
p {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  margin: 0;
}

label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2.5);
}

small {
  color: var(--f1-quiet);
  display: block;
  font-size: var(--f1-text-small);
}
</style>

<script setup lang="ts">
/** Where a link goes, and what it carried last. */
import { computed } from "vue";
import { momentText, valueText } from "@f1/sdk";
import { ChoiceControl } from "@f1/sdk/vue";
import { blockTypeOf } from "../types/block-types.ts";
import { isBlock, type DrawnEnd, type DrawnLink } from "../types/flow-graph.ts";
import { labelOf, portOf } from "./node-view.ts";
import type { Editor } from "./use-editor.ts";

const { link, editor } = defineProps<{ link: DrawnLink; editor: Editor }>();
const viewAt = ({ node }: DrawnEnd) => editor.views.value.get(node);
const ends = computed(() =>
  ([["From", "from"], ["To", "to"]] as const).map(([word, which]) => {
    const end = link[which];
    const port = portOf(viewAt(end), end.port);
    // Only what does not work has to be changed. Everything else is drawn with the mouse.
    const others = editor.canEdit.value && editor.linkState(link).problem !== undefined ? editor.portsFor(link, which).filter(({ address }) => address !== end.port) : [];
    return { word, which, others: others.map(({ address, label }) => ({ value: address, name: label })), node: end.node, title: viewAt(end)?.title ?? end.node, port: port?.label ?? labelOf(end.port.split(".")[1]!), portType: port?.portType };
  }),
);
/** A stream has no last value. Its link says whether it is open. */
const isStream = computed(() => portOf(viewAt(link.from), link.from.port)?.portType === "stream");
const isOpen = computed(() => editor.linkState(link).carried?.value === true);
/** Whoever looks at the block reads the source, and the link carries nothing. */
const isOnlyRead = computed(() => {
  const target = editor.flowGraph.value.nodes.find(({ id }) => id === link.to.node);
  return target !== undefined && isBlock(target) && blockTypeOf(target.type)?.readsSources === true;
});
const carried = computed(() => {
  const { carried } = editor.linkState(link);
  const from = portOf(viewAt(link.from), link.from.port);
  const isOnlyThat = from?.portType === "event" && from.valueType === undefined;
  return carried && { text: isOnlyThat ? "That it happened" : valueText(carried.value, from?.valueType), time: carried.ts > 0 ? momentText(carried.ts) : "" };
});
</script>

<template>
  <dl class="card">
    <template v-for="end in ends" :key="end.word">
      <dt>{{ end.word }}</dt>
      <dd>
        <button type="button" class="quiet" title="Selects it" @click="editor.select([end.node])">{{ end.title }}</button>
        <span>{{ end.port }}<small v-if="end.portType">{{ end.portType }}</small></span>
        <small v-if="end.others.length > 0">Move it to another port</small>
        <ChoiceControl v-if="end.others.length > 0" :label="`Another port on ${end.title}`" :choices="end.others" :model-value="undefined" @update:model-value="(address) => editor.moveLinkEnd(link.id, end.which, String(address))" />
      </dd>
    </template>
    <template v-if="isStream">
      <dt>Stream</dt>
      <dd><span>{{ isOnlyRead ? "Open while somebody looks" : isOpen ? "Open" : "Not open" }}</span></dd>
    </template>
    <template v-else>
      <dt>Carried last</dt>
      <dd v-if="carried"><span>{{ carried.text }}</span><small>{{ carried.time }}</small></dd>
      <dd v-else><small>Nothing yet</small></dd>
    </template>
  </dl>
</template>

<style scoped>
/* What it is at the left, and the answer at the right, with a line between the rows. */
dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  margin: 0;
}

dt,
dd {
  border-top: 1px solid var(--f1-line);
  margin: 0;
  padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3);
}

:is(dt, dd):nth-of-type(1) {
  border-top: 0;
}

dt {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: 550;
  line-height: 1.5rem;
}

dd {
  display: grid;
  gap: var(--f1-step);
  justify-items: start;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
}

span > small {
  margin-left: calc(var(--f1-step) * 1.5);
}

/* The name is where it would be without the button. */
button {
  color: var(--f1-accent);
  margin-left: calc(var(--f1-step) * -2.5);
  min-height: 1.5rem;
}

@media (max-width: 700px), (pointer: coarse) {
  button {
    min-height: var(--f1-control);
  }
}
</style>

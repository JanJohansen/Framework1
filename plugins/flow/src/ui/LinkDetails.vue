<script setup lang="ts">
/** Where a link goes, and what it carried last. */
import { computed } from "vue";
import { ChoiceControl } from "@f1/sdk/vue";
import type { DrawnEnd, DrawnLink } from "../types/drawing.ts";
import { labelOf, portOf } from "./node-view.ts";
import type { Editor } from "./use-editor.ts";
import { valueText } from "./value-text.ts";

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
const carried = computed(() => {
  const { carried } = editor.linkState(link);
  const from = portOf(viewAt(link.from), link.from.port);
  const isOnlyThat = from?.portType === "event" && from.valueType === undefined;
  return carried && { text: isOnlyThat ? "That it happened" : valueText(carried.value, from?.valueType), time: carried.ts > 0 ? new Date(carried.ts).toLocaleString(undefined, { hour12: false }) : "" };
});
</script>

<template>
  <dl>
    <template v-for="end in ends" :key="end.word">
      <dt>{{ end.word }}</dt>
      <dd><button type="button" class="quiet" @click="editor.select([end.node])">{{ end.title }}</button> {{ end.port }}<small v-if="end.portType">{{ end.portType }}</small>
        <small v-if="end.others.length > 0">Move it to another port</small>
        <ChoiceControl v-if="end.others.length > 0" :label="`Another port on ${end.title}`" :choices="end.others" :model-value="undefined" @update:model-value="(address) => editor.moveLinkEnd(link.id, end.which, String(address))" />
      </dd>
    </template>
    <dt>Carried last</dt>
    <dd v-if="carried">{{ carried.text }}<small>{{ carried.time }}</small></dd>
    <dd v-else>Nothing yet</dd>
  </dl>
</template>

<style scoped>
dl {
  display: grid;
  gap: 0.4rem;
  margin: 0;
}

dt {
  color: var(--f1-quiet);
  font-size: 0.8rem;
}

dd {
  margin: 0;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  display: block;
}

button {
  color: var(--f1-accent);
  margin-left: -0.65rem;
}
</style>

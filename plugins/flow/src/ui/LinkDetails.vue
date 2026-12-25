<script setup lang="ts">
/** Where a link goes, and what it carried last. */
import { computed } from "vue";
import type { DrawnEnd, DrawnLink } from "../types/drawing.ts";
import { labelOf, portOf } from "./node-view.ts";
import type { Editor } from "./use-editor.ts";
import { valueText } from "./value-text.ts";

const { link, editor } = defineProps<{ link: DrawnLink; editor: Editor }>();
const viewAt = ({ node }: DrawnEnd) => editor.views.value.get(node);
const ends = computed(() =>
  ([["From", link.from], ["To", link.to]] as const).map(([word, end]) => {
    const port = portOf(viewAt(end), end.port);
    return { word, node: end.node, title: viewAt(end)?.title ?? end.node, port: port?.label ?? labelOf(end.port.split(".")[1]!), portType: port?.portType };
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
      <dd><button type="button" class="quiet" @click="editor.select([end.node])">{{ end.title }}</button> {{ end.port }}<small v-if="end.portType">{{ end.portType }}</small></dd>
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

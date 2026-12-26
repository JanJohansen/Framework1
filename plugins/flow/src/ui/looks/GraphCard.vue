<script setup lang="ts">
/**
 * A graph that is in a flow, on a dashboard: the same drawing, in the size of the card, with the names of what is linked to it above. It shows what the flow that runs has
 * linked, so a change is seen when it is deployed. The name leads to the flow.
 */
import { computed, ref, shallowReactive, watch } from "vue";
import { CardTemplate } from "@f1/dashboard-sdk";
import { labelOf, type Described, type LiveObject, type Subscription } from "@f1/sdk";
import { useF1, useOpenView } from "@f1/sdk/vue";
import { graphInputs } from "../../types/block-types.ts";
import { endsOfLink, isBlock, type Drawing } from "../../types/drawing.ts";
import { pathOf } from "../flow-address.ts";
import { graphValue, mergedEntries, textAt } from "./graph.ts";
import GraphPlot from "./GraphPlot.vue";
import { useSourceHistory } from "./use-source-history.ts";

const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const openView = useOpenView();
const flowId = id.slice(0, id.lastIndexOf("/"));
const nodeId = id.slice(flowId.length + 1);
const flow = f1.subscribe(flowId) as Subscription<LiveObject | undefined>;
const drawing = computed(() => flow.data?.outputs.deployed?.value as Drawing | undefined);
const node = computed(() => drawing.value?.nodes.find((each) => each.id === nodeId));
const seconds = computed(() => Number((node.value && isBlock(node.value) && node.value.settings.seconds) || 3600));

/** What is linked to each input. */
const inputs = computed(() =>
  graphInputs.map((input, place) => ({
    input,
    place,
    addresses: (drawing.value?.links ?? []).flatMap((link) => (link.to.node === nodeId && link.to.port === `inputs.${input}` ? [endsOfLink(flowId, drawing.value!, link)?.from].filter((address) => address !== undefined) : [])),
  })),
);
const partsOf = (address: string) => ({ object: address.slice(0, address.indexOf(":")), output: address.slice(address.lastIndexOf(".") + 1) });

/** What the objects are called, and what their outputs are. One that is gone keeps its ID. */
const known = shallowReactive(new Map<string, { name?: string; described?: Described }>());
watch(
  () => inputs.value.flatMap(({ addresses }) => addresses.map((address) => partsOf(address).object)).join("\n"),
  (joined) => {
    for (const object of new Set(joined.split("\n").filter(Boolean))) {
      if (known.has(object)) continue;
      known.set(object, {});
      Promise.all([f1.get(object) as Promise<LiveObject>, f1.describe(object)]).then(([{ name }, described]) => known.set(object, { ...(name !== undefined && { name }), described }), () => {});
    }
  },
  { immediate: true },
);
function factsOf(address: string) {
  const { object, output } = partsOf(address);
  const { name = object, described } = known.get(object) ?? {};
  const port = described?.outputs[output];
  return { text: `${name}, ${port?.name ?? labelOf(output)}`, valueType: port && "valueType" in port ? port.valueType : undefined };
}

const { histories, now } = useSourceHistory(f1, () => inputs.value.flatMap(({ addresses }) => addresses), () => seconds.value);
const from = computed(() => now.value - seconds.value * 1000);
const shown = computed(() =>
  inputs.value.flatMap(({ input, place, addresses }) => {
    if (addresses.length === 0) return [];
    const facts = addresses.map(factsOf);
    const entries = mergedEntries(addresses.map((address) => histories.get(address)?.entries ?? []));
    return [{ name: facts.map(({ text }) => text).join(" and "), value: graphValue(input, place, facts[0]!.valueType, entries, from.value, now.value) }];
  }),
);
const pointed = ref<number>();

/** Each value has a line above the drawing, as long as that leaves enough room for the drawing itself. */
const lineHeight = 20;
const leastDrawing = 60;
const linesIn = (height: number) => Math.min(shown.value.length, Math.max(0, Math.floor((height - leastDrawing) / lineHeight)));
</script>

<template>
  <CardTemplate @open="openView('flow', pathOf({ flow: flowId.slice(flowId.indexOf('/') + 1), selected: [nodeId] }))">
    <template #body="{ width, height }">
      <p v-if="shown.length === 0">Nothing is linked to it in the flow that runs</p>
      <template v-else>
        <ul v-if="linesIn(height) > 0" :style="{ height: `${linesIn(height) * lineHeight}px` }" aria-label="What is shown">
          <li v-for="{ name, value } in shown" :key="value.input" :title="name"><span class="key" :class="{ band: value.isBoolean }" :style="{ background: value.color }" aria-hidden="true" /><span class="name">{{ name }}</span><span class="value">{{ textAt(value, pointed) }}</span></li>
        </ul>
        <GraphPlot v-model:pointed="pointed" :values="shown.map(({ value }) => value)" :from="from" :to="now" :width="width" :height="Math.max(leastDrawing, height - linesIn(height) * lineHeight)" label="Graph" />
      </template>
    </template>
  </CardTemplate>
</template>

<style scoped>
p {
  color: var(--f1-quiet);
  font-size: 0.85rem;
  margin: 0.25rem 0;
}

ul {
  list-style: none;
  margin: 0;
  overflow: hidden;
  padding: 0;
}

li {
  align-items: center;
  display: flex;
  font-size: 0.8rem;
  gap: 0.5rem;
  height: 20px;
  white-space: nowrap;
}

.key {
  border-radius: 2px;
  flex: none;
  height: 3px;
  width: 14px;
}

.band {
  height: 9px;
}

.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.value {
  flex: none;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
</style>

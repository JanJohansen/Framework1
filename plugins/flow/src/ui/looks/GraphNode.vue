<script setup lang="ts">
/**
 * The look of the block Graph. The rows of its inputs are the key: each has the colour, the name and the value of what is linked to it, right now or at the
 * moment that is pointed at. It reads the outputs that are linked to it, so it has something to show before the flow is deployed.
 */
import { computed, ref } from "vue";
import { NodeTemplate, type NodeInfo, type NodePort } from "@f1/flow-sdk";
import { useF1 } from "@f1/sdk/vue";
import { graphInputs } from "../../types/block-types.ts";
import { graphValue, mergedEntries, textAt } from "./graph.ts";
import GraphPlot from "./GraphPlot.vue";
import { useSourceHistory } from "./use-source-history.ts";

const { node } = defineProps<{ node: NodeInfo }>();
const seconds = computed(() => Number(node.settings.seconds));
const addresses = computed(() => Object.values(node.sources).flatMap((sources) => sources.map(({ address }) => address)));
const { histories, now } = useSourceHistory(useF1(), () => addresses.value, () => seconds.value);

const from = computed(() => now.value - seconds.value * 1000);
const values = computed(() =>
  graphInputs(node.settings.count as number).flatMap((input, place) => {
    const sources = node.sources[input];
    if (!sources) return [];
    const entries = mergedEntries(sources.map(({ address }) => histories.get(address)?.entries ?? []));
    return [graphValue(input, place, sources[0]!.valueType, entries, from.value, now.value)];
  }),
);

const pointed = ref<number>();
const nameOf = ({ name, label }: NodePort) => node.sources[name]?.map(({ nodeName, label }) => `${nodeName}, ${label}`).join(" and ") ?? label;
const valueOf = ({ name }: NodePort) => values.value.find(({ input }) => input === name);
</script>

<template>
  <NodeTemplate :min-width="200" :min-height="60">
    <template v-for="input in graphInputs(4)" :key="input" #[`input:${input}`]="{ port }">
      <span class="key" :class="{ band: valueOf(port)?.isBoolean, unused: !valueOf(port) }" :style="{ background: valueOf(port)?.color }"></span>
      <span class="name" :title="nameOf(port)">{{ nameOf(port) }}</span>
      <span v-if="valueOf(port)" class="value">{{ textAt(valueOf(port)!, pointed) }}</span>
    </template>
    <template #body="{ width, height }">
      <p v-if="values.length === 0" class="empty">Link a number or a boolean to it</p>
      <GraphPlot v-else v-model:pointed="pointed" :values="values" :from="from" :to="now" :width="width" :height="height" :label="node.name" />
    </template>
  </NodeTemplate>
</template>

<style scoped>
.key {
  border-radius: 2px;
  flex: none;
  height: 3px;
  width: 14px;
}

.band {
  height: 9px;
}

.unused {
  background: var(--f1-line);
}

.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.value {
  flex: none;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  padding-right: 0.7rem;
}

.empty {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 1rem;
  text-align: center;
}
</style>

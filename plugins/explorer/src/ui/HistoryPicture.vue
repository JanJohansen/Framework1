<script setup lang="ts">
/** What is known of an output in a period: a graph, a band or a table, or a text when there is nothing to show. */
import { computed } from "vue";
import { ownValueText } from "@f1/sdk";
import { ProgressText } from "@f1/sdk/vue";
import HistoryBand from "./HistoryBand.vue";
import HistoryGraph from "./HistoryGraph.vue";
import HistoryTable from "./HistoryTable.vue";
import { notRecorded, type HistoryPort, type Picture } from "./history.ts";
import { textOf } from "./object-details.ts";
import type { ShownHistory } from "./use-history.ts";

const { port, picture } = defineProps<{
  port: HistoryPort;
  /** `undefined` while it is fetched for the first time. */
  shown: ShownHistory | undefined;
  /** What `pictureOf` made of it. */
  picture: Picture;
  failure: string;
  /** Shows the numbers instead of the graph or the band. */
  asTable?: boolean;
}>();
const possible = computed(() => [...(port.choices?.keys() ?? [])]);
/** The numbers of a graph stay numbers, since they are beside averages. */
const ownText = (value: unknown) => (picture.look === "graph" ? undefined : ownValueText(value, port.valueType));
const valueText = (value: unknown) => (picture.isEvent && value === null ? "Happened" : (ownText(value) ?? port.choices?.get(value) ?? textOf(value)));
</script>

<template>
  <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
  <p v-else-if="!shown"><ProgressText text="Loading" /></p>
  <p v-else-if="!picture.hasContent">{{ shown.history.recording === notRecorded ? "Nothing has been recorded in this time." : picture.isEvent ? "It has not happened in this time, as far as F1 knows." : "Nothing is known of this time." }}</p>
  <HistoryTable v-else-if="picture.look === 'list' || asTable" :rows="picture.rows" :look="picture.look" :is-event="picture.isEvent" :unit="port.unit" :text-of="valueText" />
  <HistoryGraph v-else-if="picture.look === 'graph'" :spans="picture.spans" :from="shown.from" :to="shown.to" :unit="port.unit" :label="`Graph of ${port.label}`" />
  <HistoryBand v-else :spans="picture.spans" :from="shown.from" :to="shown.to" :choices="possible" :text-of="valueText" :label="`${port.label} over time`" />
  <p v-if="shown?.history.isCut && picture.hasContent" class="cut">Only the latest {{ shown.history.entries.length }} are shown.</p>
</template>

<style scoped>
p {
  margin: 0;
}

.failure {
  color: var(--f1-bad);
}

.cut {
  color: var(--f1-quiet);
  margin-top: calc(var(--f1-step) * 3);
}
</style>

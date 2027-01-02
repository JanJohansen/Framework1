<script setup lang="ts">
/** A saved view on a dashboard: its outputs with what they were, and the drawing, in the room that the card has. The name leads to the view in Browse, for somebody who may open History. */
import { computed, ref, shallowReactive, watch } from "vue";
import { CardTemplate } from "@f1/dashboard-sdk";
import { addressOfOutput, momentText, type LiveObject, type Subscription } from "@f1/sdk";
import { useCanOpenView, useF1, useOpenView } from "@f1/sdk/vue";
import type { OutputPlace, SeenHistory } from "../types/saved-view.ts";
import { emptyBrowse, pathOf } from "./address.ts";
import { drawnOutput, lanesOf, summaryOf, textAt } from "./drawing.ts";
import HistoryDrawing from "./HistoryDrawing.vue";
import { lastText, rangeOf, usualPeriod } from "./period.ts";
import { useDescriptions } from "./use-descriptions.ts";
import { useHistories } from "./use-histories.ts";

const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const openView = useOpenView();
const canOpenHistory = useCanOpenView("history");
const open = () => openView("history", pathOf({ ...emptyBrowse, view: id }));
const view = f1.subscribe(id) as Subscription<LiveObject | undefined>;
const seen = computed(() => (view.data?.outputs.view?.value as SeenHistory | undefined) ?? { shown: [], period: usualPeriod });

const addressOf = ({ object, output }: OutputPlace) => addressOfOutput(object, output);
const { histories, failures, now } = useHistories(() => seen.value.shown.map(addressOf), () => seen.value.period);
const descriptions = useDescriptions();
/** What the objects are called. One that is gone keeps its ID. */
const names = shallowReactive(new Map<string, string>());
watch(
  () => seen.value.shown,
  (shown) => {
    for (const object of new Set(shown.map((each) => each.object))) {
      descriptions.ask(object);
      if (!names.has(object)) (f1.get(object) as Promise<LiveObject>).then(({ name }) => name !== undefined && names.set(object, name), () => {});
    }
  },
  { immediate: true },
);

const range = computed(() => rangeOf(seen.value.period, now.value));
const outputs = computed(() =>
  seen.value.shown.map((output, place) => {
    const address = addressOf(output);
    const { history, known } = histories.get(address) ?? { history: undefined, known: { from: Infinity, to: -Infinity } };
    return drawnOutput({ address, objectName: names.get(output.object) ?? output.object, facts: descriptions.factsOf(output.object, output.output), place, history, known }, range.value.from, range.value.to);
  }),
);
const lanes = computed(() => lanesOf(outputs.value, range.value.from, range.value.to));

const pointed = ref<number>();
const readingOf = (index: number) => {
  const output = outputs.value[index]!;
  if (failures.has(output.address)) return failures.get(output.address)!;
  if (!histories.has(output.address)) return "…";
  return pointed.value === undefined ? summaryOf(output) : textAt(output, pointed.value, seen.value.period.length / 150);
};
const time = computed(() => {
  if (pointed.value !== undefined) return momentText(pointed.value);
  const { length, to } = seen.value.period;
  if (to !== undefined) return `Until ${momentText(to, "minutes")}`;
  const text = lastText(length);
  return text.charAt(0).toUpperCase() + text.slice(1);
});

/** Each output has a line above the drawing, as long as that leaves enough room for the drawing itself. */
const lineHeight = 20;
const leastDrawing = 110;
const linesIn = (height: number) => Math.min(outputs.value.length + 1, Math.max(0, Math.floor((height - leastDrawing) / lineHeight)));
</script>

<template>
  <CardTemplate :on-open="canOpenHistory ? open : undefined">
    <template #body="{ height }">
      <div class="view">
        <ul v-if="linesIn(height) > 0" :style="{ height: `${linesIn(height) * lineHeight}px` }" aria-label="What is shown">
          <li class="time">{{ time }}</li>
          <li v-for="(output, index) in outputs" :key="output.address" :title="`${output.objectName}: ${output.label}`">
            <span class="swatch" :style="{ background: output.color }" aria-hidden="true" /><span class="what">{{ output.label }} <small>{{ output.objectName }}</small></span><span class="reading">{{ readingOf(index) }}</span>
          </li>
        </ul>
        <div class="drawing"><HistoryDrawing v-model:pointed="pointed" :lanes="lanes" :from="range.from" :to="range.to" :height="Math.max(leastDrawing, height - linesIn(height) * lineHeight) - 4" /></div>
      </div>
    </template>
  </CardTemplate>
</template>

<style scoped>
.view {
  display: flex;
  flex-direction: column;
  height: 100%;
}

ul {
  flex: none;
  list-style: none;
  margin: 0;
  overflow: hidden;
  padding: 0;
}

li {
  align-items: center;
  display: flex;
  font-size: var(--f1-text-small);
  gap: calc(var(--f1-step) * 2);
  height: 20px;
  white-space: nowrap;
}

.time,
small {
  color: var(--f1-quiet);
  font-variant-numeric: tabular-nums;
}

.what {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.reading {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  max-width: 55%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.swatch {
  border-radius: calc(var(--f1-radius) / 2);
  flex: none;
  height: 0.65rem;
  width: 0.65rem;
}

/* A view with more graphs than there is room for can be scrolled. */
.drawing {
  flex: 1;
  min-height: 0;
  overflow: hidden auto;
}
</style>

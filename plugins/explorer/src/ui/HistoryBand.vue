<script setup lang="ts">
/**
 * The history of true and false, or of a choice: a band with a colour for each value, and below it how long each lasted. Where the entries are
 * compacted, the height of each colour is how much of the time it had.
 */
import { computed } from "vue";
import type { ScaleTime } from "d3-scale";
import HistoryPlot from "./HistoryPlot.vue";
import { coloursOf, durationText, timesOf, valuesOf, type Span } from "./history.ts";

const { spans, choices } = defineProps<{
  spans: readonly Span[];
  from: number;
  to: number;
  label: string;
  /** Everything that the output can be, which decides the colours. */
  choices: readonly unknown[];
  textOf: (value: unknown) => string;
}>();

const height = 72;
const times = computed(() => timesOf(spans).sort((first, second) => second.duration - first.duration));
const known = computed(() => times.value.reduce((sum, { duration }) => sum + duration, 0));
const colours = computed(() => coloursOf(choices, times.value.map(({ value }) => value)));

/** The parts of a span, from the bottom. They are always in the same order, so that a colour is in the same place in every span. */
function partsOf(span: Span, x: ScaleTime<number, number>) {
  const order = times.value.map(({ value }) => value);
  const values = [...valuesOf(span)].sort((first, second) => order.indexOf(first.value) - order.indexOf(second.value));
  const total = values.reduce((sum, { duration }) => sum + duration, 0);
  const left = x(span.from);
  let y = height;
  return values.map(({ value, duration }) => {
    const part = (duration / total) * height;
    y -= part;
    return { colour: colours.value.get(value), x: left, y, width: Math.max(0.5, x(span.to) - left), height: part };
  });
}
const share = (duration: number) => {
  const percent = (duration / known.value) * 100;
  return percent > 0 && percent < 1 ? "under 1%" : `${Math.round(percent)}%`;
};
</script>

<template>
  <HistoryPlot
    v-slot="{ x }"
    :spans="spans"
    :from="from"
    :to="to"
    :height="height"
    :label="label"
    :reading-of="(span) => ('value' in span ? [textOf(span.value)] : valuesOf(span).map(({ value, duration }) => `${textOf(value)}: ${durationText(duration)}`))"
  >
    <template v-for="span in spans" :key="span.from">
      <rect v-for="(part, index) in partsOf(span, x)" :key="index" :x="part.x" :y="part.y" :width="part.width" :height="part.height" :fill="part.colour" shape-rendering="crispEdges" />
    </template>
  </HistoryPlot>
  <ul class="values" aria-label="How long each lasted">
    <li v-for="{ value, duration } in times" :key="String(value)">
      <span class="swatch" :style="{ background: colours.get(value) }" aria-hidden="true" />{{ textOf(value) }}
      <small>{{ durationText(duration) }}, {{ share(duration) }}</small>
    </li>
  </ul>
</template>

<style scoped>
.values {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 6);
  list-style: none;
  margin: calc(var(--f1-step) * 3) 0 0;
  padding: 0;
}

.values li {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
}

.values small {
  color: var(--f1-quiet);
}

.swatch {
  border: 1px solid var(--f1-line);
  border-radius: calc(var(--f1-radius) / 2);
  flex: none;
  height: 0.9rem;
  width: 0.9rem;
}
</style>

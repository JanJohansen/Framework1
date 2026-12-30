<script setup lang="ts">
/** The last day of an output, small and without numbers: a line for a number, and a band for true, false and choices. What is not known is left empty. */
import { computed } from "vue";
import { coloursOf, decimalsOf, linesOf, lookOf, numbersOf, numberText, spansOf, standardTypeOf, statisticsOf, timesOf, valuesOf, type AnyValueType, type History } from "@f1/sdk";

const { history, from, to, valueType } = defineProps<{ history: History; from: number; to: number; valueType?: unknown }>();

const look = computed(() => lookOf({ isEvent: history.portType === "event", valueType }, history.entries));
const spans = computed(() => spansOf(history.entries, from, to));
const x = (time: number) => ((time - from) / (to - from)) * 100;

const numbers = computed(() => spans.value.filter((span) => numbersOf(span) !== undefined));
const statistics = computed(() => (look.value === "graph" ? statisticsOf(numbers.value) : undefined));
/** One path for each time in which something is known. A value holds until the next one, so the line has steps. */
const lines = computed(() => {
  if (!statistics.value) return [];
  const { min, max } = statistics.value;
  // A value that never changes is in the middle. The line is drawn as wide as it is, so it needs some room at the edges.
  const y = (value: number) => (max === min ? 50 : 95 - ((value - min) / (max - min)) * 90);
  return linesOf(numbers.value).map((part) => {
    const steps = part.map((span) => `${x(span.from).toFixed(2)},${y(numbersOf(span)!.average).toFixed(2)}H${x(span.to).toFixed(2)}`);
    const line = `M${steps.join("L")}`;
    return { line, area: `${line}V100H${x(part[0]!.from).toFixed(2)}Z` };
  });
});
const parts = computed(() => {
  if (look.value !== "band") return [];
  const { choices } = standardTypeOf(valueType as AnyValueType);
  const colours = coloursOf(Array.isArray(choices) ? choices.map(({ value }: { value: unknown }) => value) : [], timesOf(spans.value).map(({ value }) => value));
  // Where the entries are summed up, each value has its share of the time.
  return spans.value.flatMap((span) => {
    const values = valuesOf(span);
    const all = values.reduce((sum, { duration }) => sum + duration, 0);
    let start = span.from;
    return values.map(({ value, duration }) => {
      const width = ((span.to - span.from) * duration) / all;
      const part = { x: x(start), width: x(start + width) - x(start), color: colours.get(value)! };
      start += width;
      return part;
    });
  });
});
const hint = computed(() => {
  if (!statistics.value) return "The last day";
  const { min, max } = statistics.value;
  const { unit } = standardTypeOf(valueType as AnyValueType);
  const decimals = Math.min(2, decimalsOf([min, max]));
  return `The last day: ${numberText(min, decimals)} to ${numberText(max, decimals)}${typeof unit === "string" ? ` ${unit}` : ""}`;
});
</script>

<template>
  <svg v-if="look !== 'list'" class="day" :class="look" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" :aria-label="hint">
    <title>{{ hint }}</title>
    <template v-for="({ line, area }, index) in lines" :key="index">
      <path class="area" :d="area" />
      <path class="line" :d="line" />
    </template>
    <rect v-for="(part, index) in parts" :key="index" :x="part.x" y="0" :width="part.width" height="100" :fill="part.color" />
  </svg>
</template>

<style scoped>
.day {
  display: block;
  height: 100%;
  width: 100%;
}

.band {
  border-radius: calc(var(--f1-radius) / 2);
  max-height: 0.9rem;
}

.line {
  fill: none;
  stroke: var(--f1-series-1);
  stroke-width: 1.75;
  vector-effect: non-scaling-stroke;
}

.area {
  fill: var(--f1-series-1);
  opacity: 0.14;
}
</style>

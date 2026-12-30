<script setup lang="ts">
/** The history of a number: a line of what it was, and around it an area from the lowest to the highest where the entries are compacted. */
import { computed } from "vue";
import { scaleLinear } from "d3-scale";
import HistoryPlot from "./HistoryPlot.vue";
import { decimalsOf, linesOf, numbersOf, numberText, rangeOf, statisticsOf, stepsOf, type Span } from "./history.ts";

const { spans: given, unit = "" } = defineProps<{ spans: readonly Span[]; from: number; to: number; label: string; unit?: string }>();

const height = 260;
/** Values that are no numbers can be left from before the output was changed. */
const spans = computed(() => given.filter((span) => numbersOf(span) !== undefined));
const statistics = computed(() => statisticsOf(spans.value));
const decimals = computed(() => (statistics.value ? decimalsOf([statistics.value.min, statistics.value.max]) : 0));
const y = computed(() => {
  const { min, max } = statistics.value ?? { min: 0, max: 1 };
  // A value that never changes is in the middle.
  const room = min === max ? Math.abs(min) * 0.1 || 1 : 0;
  return scaleLinear()
    .domain([min - room, max + room])
    .nice(5)
    .range([height - 1, 8]);
});
const ticks = computed(() => y.value.ticks(5).map((value) => ({ value, text: y.value.tickFormat(5)(value), place: Math.round(y.value(value)) + 0.5 })));
const margin = computed(() => Math.max(...ticks.value.map(({ text }) => text.length), 2) * 7.5 + 10);
const lines = computed(() => linesOf(spans.value));

const written = (number: number, decimals: number) => `${numberText(number, decimals)}${unit && ` ${unit}`}`;
function readingOf(span: Span): string[] {
  const { min, average, max } = numbersOf(span)!;
  if (min === max) return [written(average, 3)];
  return [`${written(average, decimals.value + 1)} on average`, `${numberText(min, 3)} to ${written(max, 3)}`];
}
</script>

<template>
  <dl v-if="statistics" class="statistics">
    <div><dt>Lowest</dt><dd>{{ written(statistics.min, 3) }}</dd></div>
    <div><dt>Average</dt><dd>{{ written(statistics.average, decimals + 1) }}</dd></div>
    <div><dt>Highest</dt><dd>{{ written(statistics.max, 3) }}</dd></div>
  </dl>
  <HistoryPlot v-slot="{ x, width }" :spans="spans" :from="from" :to="to" :height="height" :margin="margin" :label="label" :reading-of="readingOf">
    <g class="axis">
      <g v-for="tick in ticks" :key="tick.value">
        <line :x1="margin" :x2="width" :y1="tick.place" :y2="tick.place" />
        <text :x="margin - 8" :y="tick.place" dy="0.32em" text-anchor="end">{{ tick.text }}</text>
      </g>
    </g>
    <template v-for="line in lines" :key="line[0]!.from">
      <path v-if="line.some((span) => 'compacted' in span)" class="range" :d="rangeOf(line, x, y)" />
      <path class="line" :d="stepsOf(line, ({ average }) => average, x, y)" />
    </template>
  </HistoryPlot>
</template>

<style scoped>
.statistics {
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-step) calc(var(--f1-step) * 8);
  margin: 0 0 calc(var(--f1-step) * 4);
}

dt {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

dd {
  font-size: var(--f1-text-large);
  font-weight: 600;
  margin: 0;
}

.axis line {
  stroke: var(--f1-line);
}

.axis text {
  fill: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-variant-numeric: tabular-nums;
}

.line {
  fill: none;
  stroke: var(--f1-state);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.range {
  fill: var(--f1-state);
  opacity: 0.22;
}
</style>

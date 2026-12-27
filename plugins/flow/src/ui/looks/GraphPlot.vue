<script setup lang="ts">
/**
 * The drawing of a graph: a plot for each unit, a band for each boolean below them, and one axis of time. D3 calculates, and Vue draws. Pointing at it gives the
 * moment in `pointed`, and what the values were then is shown where the names are. A finger that moves sideways reads it, and one that moves up or down scrolls.
 */
import { computed, useId } from "vue";
import { scaleLinear, scaleTime } from "d3-scale";
import { clockText, midnightsIn, momentText, tickText, unknownIn } from "@f1/sdk";
import { pathsOf, placesIn, plotsOf, textAt, truePartsOf, type GraphValue } from "./graph.ts";

const { values, from, to, width, height, label } = defineProps<{ values: readonly GraphValue[]; from: number; to: number; width: number; height: number; label: string }>();
const pointed = defineModel<number>("pointed");

const plots = computed(() => plotsOf(values));
const bands = computed(() => values.filter(({ isBoolean }) => isBoolean));
const places = computed(() => placesIn(width, height, plots.value.length, bands.value.length));

const drawnPlots = computed(() => {
  const scaled = plots.value.map((plot, index) => {
    const { top, height } = places.value.plots[index]!;
    const y = scaleLinear().domain(plot.domain).nice(3).range([top + height, top]);
    const count = Math.max(2, Math.min(6, Math.floor(height / 30)));
    return { ...plot, top, y, ticks: y.ticks(count).map((value) => ({ value, text: y.tickFormat(count)(value), place: Math.round(y(value)) + 0.5 })) };
  });
  return scaled;
});
/** The room for the numbers at the left, which is the same for all plots, so that the times are below each other. */
const left = computed(() => (places.value.hasNumbers ? Math.max(18, ...drawnPlots.value.flatMap(({ ticks }) => ticks.map(({ text }) => text.length * 6.5))) + 14 : 10));
const right = computed(() => width - 12);
const x = computed(() => scaleTime().domain([from, to]).range([left.value, right.value]));
const times = computed(() =>
  x.value
    .ticks(Math.max(2, Math.floor((right.value - left.value) / 75)))
    .map((time) => ({ time: time.getTime(), text: tickText(time), place: x.value(time) }))
    // A text at the edge would be cut off.
    .filter(({ place }) => place >= left.value + 12 && place < right.value - 14),
);
/** Where a new date begins. Closer than 20 pixels, the lines would hide the rest. */
const midnights = computed(() => midnightsIn(from, to, Math.floor((right.value - left.value) / 20)).map((time) => ({ time, place: Math.round(x.value(time)) + 0.5 })));
/** The times in which nothing is known of any of the values. */
const unknown = computed(() => {
  const spans = values.flatMap((value) => value.spans).sort((first, second) => first.from - second.from);
  return unknownIn(spans, from, to).filter((gap) => x.value(gap.to) - x.value(gap.from) >= 1);
});
const summary = computed(() => `${label}: ${values.map((value) => textAt(value, undefined) || "nothing is known").join(", ")}`);
const pointedText = computed(() => (pointed.value === undefined ? "" : (to - from > 86_400_000 ? momentText : clockText)(pointed.value, to - from <= 3_600_000 ? "seconds" : "minutes")));

/** The drawing can be zoomed, so what the browser says is turned into its own pixels. */
function point(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect();
  const place = ((event.clientX - box.left) / box.width) * width;
  pointed.value = Math.min(to - 1, Math.max(from, x.value.invert(place).getTime()));
}
const id = useId();
</script>

<template>
  <svg class="plot" :viewBox="`0 0 ${width} ${height}`" :width="width" :height="height" role="img" :aria-label="summary" @pointerdown="point" @pointermove="point" @pointercancel="pointed = undefined" @pointerleave="pointed = undefined">
    <defs>
      <pattern :id="id" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="6" class="hatch" /></pattern>
    </defs>
    <!-- Something to point at also where nothing is drawn. -->
    <rect class="ground" :width="width" :height="height" />
    <rect v-for="gap in unknown" :key="gap.from" class="unknown" :x="x(gap.from)" y="4" :width="x(gap.to) - x(gap.from)" :height="Math.max(0, places.bottom - 4)" :fill="`url(#${id})`" />
    <line v-for="{ time, place } in midnights" :key="time" class="midnight" :x1="place" :x2="place" y1="2" :y2="places.bottom" />
    <g v-for="plot in drawnPlots" :key="plot.unit" class="unit" :data-unit="plot.unit">
      <g v-if="places.hasNumbers" class="axis">
        <g v-for="tick in plot.ticks" :key="tick.value">
          <line :x1="left" :x2="right" :y1="tick.place" :y2="tick.place" />
          <text :x="left - 6" :y="tick.place" dy="0.32em" text-anchor="end">{{ tick.text }}</text>
        </g>
      </g>
      <g v-for="value in plot.values" :key="value.input" :data-value="value.input" :style="{ color: value.color }">
        <template v-for="(path, index) in pathsOf(value, x, plot.y)" :key="index">
          <path v-if="path.range" class="range" :d="path.range" />
          <path class="line" :d="path.line" />
        </template>
      </g>
      <text v-if="drawnPlots.length > 1 && places.hasNumbers && plot.unit" class="name" :x="left + 4" :y="plot.top + 9">{{ plot.unit }}</text>
    </g>
    <g v-for="(value, index) in bands" :key="value.input" :data-value="value.input" :style="{ color: value.color }">
      <line class="ground-line" :x1="left" :x2="right" :y1="places.bands[index]!.top + places.bands[index]!.height" :y2="places.bands[index]!.top + places.bands[index]!.height" />
      <rect v-for="part in truePartsOf(value)" :key="part.from" class="true" :x="x(part.from)" :y="places.bands[index]!.top" :width="Math.max(1, x(part.to) - x(part.from))" :height="places.bands[index]!.height" :opacity="0.25 + 0.75 * part.share" />
    </g>
    <g v-if="places.hasTimes" class="axis">
      <line :x1="left" :x2="right" :y1="places.bottom + 0.5" :y2="places.bottom + 0.5" />
      <template v-if="pointed === undefined"><text v-for="tick in times" :key="tick.time" :x="tick.place" :y="places.bottom + 13" text-anchor="middle">{{ tick.text }}</text></template>
      <text v-else class="moment" :x="Math.min(right - 30, Math.max(left + 30, x(pointed)))" :y="places.bottom + 13" text-anchor="middle">{{ pointedText }}</text>
    </g>
    <line v-if="pointed !== undefined" class="pointer" :x1="x(pointed)" :x2="x(pointed)" y1="2" :y2="places.bottom" />
  </svg>
</template>

<style scoped>
.plot {
  display: block;
  /* The browser would otherwise take every movement of a finger for scrolling. In the flow editor, the canvas around it takes them all. */
  touch-action: pan-y;
}

.ground {
  fill: transparent;
}

.hatch {
  stroke: var(--f1-border);
  stroke-width: 1.5;
}

.unknown {
  opacity: 0.35;
}

.axis line,
.ground-line {
  stroke: var(--f1-line);
}

.midnight {
  opacity: 0.6;
  stroke: var(--f1-border);
  stroke-dasharray: 2 4;
}

text {
  fill: var(--f1-quiet);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.moment {
  fill: var(--f1-text);
  font-weight: 600;
}

.line {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.range {
  fill: currentColor;
  opacity: 0.2;
}

.true {
  fill: currentColor;
}

.pointer {
  pointer-events: none;
  stroke: var(--f1-quiet);
}
</style>

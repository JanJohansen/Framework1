<script setup lang="ts">
/**
 * What a graph and a band of history have in common: the axis of time, the times in which nothing is known, and a line that follows the mouse,
 * a finger or the arrow keys, and says what was there. The marks themselves are in the slot, which gets the scale of time and the width.
 */
import { midnightsIn, periodText, tickText } from "@f1/sdk";
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from "vue";
import { scaleTime } from "d3-scale";
import { durationText, unknownIn, type Period, type Span } from "./history.ts";

const { spans, from, to, height, margin = 0, readingOf } = defineProps<{
  spans: readonly Span[];
  from: number;
  to: number;
  /** Of the marks, without the axis. */
  height: number;
  /** The room for an axis at the left. */
  margin?: number;
  /** What the plot is, for those who cannot see it. */
  label: string;
  /** What is said about a span, one line for each thing. */
  readingOf: (span: Span) => readonly string[];
}>();

const plot = useTemplateRef("plot");
const width = ref(600);
const observer = new ResizeObserver(([entry]) => (width.value = Math.max(200, entry!.contentRect.width)));
onMounted(() => observer.observe(plot.value!));
onBeforeUnmount(() => observer.disconnect());

const x = computed(() => scaleTime().domain([from, to]).range([margin, width.value - 1]));
const ticks = computed(() =>
  x.value
    .ticks(Math.max(2, Math.floor((width.value - margin) / 90)))
    .map((time) => ({ time: time.getTime(), text: tickText(time), place: x.value(time) }))
    // A text at the edge would be cut off.
    .filter(({ place }) => place >= Math.max(margin, 32) && place < width.value - 30),
);
/** Where a new date begins. Closer than 20 pixels, the lines would hide the rest. */
const midnights = computed(() => midnightsIn(from, to, Math.floor((width.value - margin) / 20)).map((time) => ({ time, place: Math.round(x.value(time)) + 0.5 })));
const unknown = computed(() => unknownIn(spans, from, to));

/** The time that is pointed at. */
const pointed = ref<number>();
const pointedPart = computed<Span | Period | undefined>(() => {
  const time = pointed.value;
  if (time === undefined) return undefined;
  const isIn = (part: Period) => part.from <= time && time < part.to;
  return spans.find(isIn) ?? unknown.value.find(isIn);
});
const lines = computed(() => {
  const part = pointedPart.value;
  if (!part) return [];
  return "value" in part || "compacted" in part ? readingOf(part) : ["Nothing is known"];
});
const when = computed(() => (pointedPart.value ? `${periodText(pointedPart.value.from, pointedPart.value.to)} · ${durationText(pointedPart.value.to - pointedPart.value.from)}` : ""));

function point(event: PointerEvent) {
  const place = event.clientX - plot.value!.getBoundingClientRect().left;
  pointed.value = Math.min(to - 1, Math.max(from, x.value.invert(place).getTime()));
}

/** With the keys, one goes from one part to the next, however short it is. */
function move(event: KeyboardEvent) {
  const parts = [...spans, ...unknown.value].sort((first, second) => first.from - second.from);
  if (parts.length === 0) return;
  const current = pointedPart.value ? parts.indexOf(pointedPart.value) : parts.length;
  const next = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: parts.length - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  pointed.value = parts[Math.min(parts.length - 1, Math.max(0, next))]!.from;
}

const id = useId();
</script>

<template>
  <div ref="plot" class="plot">
    <svg
      :width="width"
      :height="height + 26"
      role="slider"
      tabindex="0"
      :aria-label="label"
      :aria-valuemin="from"
      :aria-valuemax="to"
      :aria-valuenow="pointed ?? to"
      :aria-valuetext="lines.length > 0 ? `${lines.join(', ')}. ${when}` : 'Use the arrow keys'"
      @pointermove="point"
      @pointerdown="point"
      @pointerleave="pointed = undefined"
      @blur="pointed = undefined"
      @keydown="move"
    >
      <defs>
        <pattern :id="id" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="6" class="hatch" /></pattern>
      </defs>
      <rect v-for="gap in unknown" :key="gap.from" class="unknown" :x="x(gap.from)" :width="Math.max(1, x(gap.to) - x(gap.from))" :height="height" :fill="`url(#${id})`" />
      <line v-for="{ time, place } in midnights" :key="time" class="midnight" :x1="place" :x2="place" :y2="height" />
      <slot :x="x" :width="width" />
      <g class="axis">
        <line :x1="margin" :x2="width" :y1="height + 0.5" :y2="height + 0.5" />
        <g v-for="tick in ticks" :key="tick.time" :transform="`translate(${tick.place}, ${height})`">
          <line y2="4" />
          <text y="18" text-anchor="middle">{{ tick.text }}</text>
        </g>
      </g>
      <line v-if="pointed !== undefined" class="pointer" :x1="x(pointed)" :x2="x(pointed)" :y2="height" />
    </svg>
    <div v-if="lines.length > 0" class="reading" :class="{ left: x(pointed!) > width / 2 }" :style="{ '--place': `${x(pointed!)}px`, '--width': `${width}px` }">
      <strong v-for="line in lines" :key="line">{{ line }}</strong>
      <small>{{ when }}</small>
    </div>
    <p v-if="unknown.length > 0" class="key">
      <svg width="14" height="14" aria-hidden="true"><rect class="unknown" width="14" height="14" :fill="`url(#${id})`" /></svg>
      Nothing is known, such as because F1 was not running, or because it was not recorded
    </p>
  </div>
</template>

<style scoped>
.plot {
  min-width: 0;
  position: relative;
}

[role="slider"] {
  cursor: crosshair;
  display: block;
  /* A finger that moves sideways reads the plot, and one that moves up or down scrolls. */
  touch-action: pan-y;
}

.hatch {
  stroke: var(--f1-border);
  stroke-width: 1.5;
}

.unknown {
  opacity: 0.45;
}

.key {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  font-size: var(--f1-text-small);
  gap: calc(var(--f1-step) * 2);
  margin: calc(var(--f1-step) * 1.5) 0 0;
}

.key svg {
  flex: none;
}

.axis line {
  stroke: var(--f1-line);
}

.midnight {
  opacity: 0.6;
  stroke: var(--f1-border);
  stroke-dasharray: 2 4;
}

.axis text {
  fill: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

.pointer {
  pointer-events: none;
  stroke: var(--f1-quiet);
}

.reading {
  background: var(--f1-raised);
  border: 1px solid var(--f1-border);
  border-radius: var(--f1-radius);
  display: grid;
  left: calc(var(--place) + 0.6rem);
  max-width: calc(var(--width) / 2 - 1.2rem);
  padding: var(--f1-step) calc(var(--f1-step) * 2.5);
  pointer-events: none;
  position: absolute;
  top: 0.4rem;
  width: max-content;
}

.reading.left {
  left: auto;
  right: calc(var(--width) - var(--place) + 0.6rem);
}

.reading small {
  color: var(--f1-quiet);
}
</style>

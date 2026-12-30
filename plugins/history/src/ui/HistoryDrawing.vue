<script setup lang="ts">
/**
 * The drawing of the browser: below each other a graph for each unit, a band for what is not a number, and marks for events, with one axis of time. D3 calculates, and Vue draws.
 *
 * The moment that the mouse, a finger or the arrow keys point at is in `pointed`, and what everything was then is shown outside. Dragging with the mouse marks a part to zoom
 * to, and the wheel zooms while Ctrl is held, which is also what two fingers on a touchpad do. Without Ctrl, it scrolls the page.
 *
 * On a card of a dashboard, it is given a height that it has to fit in, and shows only the period of the saved view, so nothing zooms.
 */
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from "vue";
import { scaleLinear, scaleTime } from "d3-scale";
import { midnightsIn, momentText, tickText } from "@f1/sdk";
import { bandPartsOf, pathsOf, type Lane } from "./drawing.ts";

const { lanes, from, to, height: wantedHeight } = defineProps<{ lanes: readonly Lane[]; from: number; to: number; /** In pixels. Without it, the drawing is as high as it needs to be. */ height?: number }>();
const canZoom = computed(() => wantedHeight === undefined);
const pointed = defineModel<number>("pointed");
const emit = defineEmits<{ mark: [from: number, to: number]; zoom: [factor: number, around: number] }>();

const frame = useTemplateRef("frame");
const width = ref(800);
const observer = new ResizeObserver(([entry]) => (width.value = Math.max(240, entry!.contentRect.width)));
onMounted(() => observer.observe(frame.value!));
onBeforeUnmount(() => observer.disconnect());

const titleHeight = 20;
const rowHeight = 26;
const laneGap = 14;
const axisHeight = 24;
/** With less, a line says nothing. */
const leastGraphHeight = 40;

/** Where each lane is, from above. A graph that is alone gets more room. */
const placed = computed(() => {
  const graphs = lanes.filter(({ type }) => type === "graph").length;
  const usualHeight = graphs === 1 ? 260 : graphs === 2 ? 180 : 140;
  const others = lanes.length * (titleHeight + laneGap) + (lanes.length - graphs) * rowHeight + axisHeight + 6 - laneGap;
  const graphHeight = wantedHeight === undefined ? usualHeight : Math.max(leastGraphHeight, Math.floor((wantedHeight - others) / Math.max(1, graphs)));
  let top = 0;
  return lanes.map((lane) => {
    const height = lane.type === "graph" ? graphHeight : rowHeight;
    const place = { lane, title: top + 13, top: top + titleHeight, height };
    top += titleHeight + height + laneGap;
    return place;
  });
});
const bottom = computed(() => placed.value.reduce((end, { top, height }) => Math.max(end, top + height), 0) + 6);

const graphs = computed(() =>
  placed.value.flatMap(({ lane, title, top, height }) => {
    if (lane.type !== "graph") return [];
    const y = scaleLinear().domain(lane.domain).nice(5).range([top + height, top]);
    const count = Math.max(2, Math.floor(height / 40));
    return [{ lane, title, top, height, y, ticks: y.ticks(count).map((value) => ({ value, text: y.tickFormat(count)(value), place: Math.round(y(value)) + 0.5 })) }];
  }),
);
const rows = computed(() => placed.value.flatMap(({ lane, title, top, height }) => (lane.type === "row" ? [{ output: lane.output, title, top, height }] : [])));

/** The room for the numbers at the left, which is the same for all, so that the times are below each other. */
const left = computed(() => (graphs.value.length === 0 ? 1 : Math.max(2, ...graphs.value.flatMap(({ ticks }) => ticks.map(({ text }) => text.length))) * 7.5 + 10));
const right = computed(() => width.value - 1);
const x = computed(() => scaleTime().domain([from, to]).range([left.value, right.value]));
const times = computed(() =>
  x.value
    .ticks(Math.max(2, Math.floor((right.value - left.value) / 95)))
    .map((time) => ({ time: time.getTime(), text: tickText(time), place: x.value(time) }))
    // A text at the edge would be cut off.
    .filter(({ place }) => place >= left.value + 20 && place < right.value - 28),
);

/** Where a new date begins. Closer than 20 pixels, the lines would hide the rest. */
const midnights = computed(() => midnightsIn(from, to, Math.floor((right.value - left.value) / 20)).map((time) => ({ time, place: Math.round(x.value(time)) + 0.5 })));

/** The text of a part of a band, when there is room for it. About seven pixels for each letter. */
const fits = (text: string, room: number) => text.length * 7 + 10 < room;

const timeAt = (event: MouseEvent) => {
  const box = frame.value!.getBoundingClientRect();
  // A dashboard can be made larger or smaller as a whole, and the drawing knows nothing about that.
  const place = ((event.clientX - box.left) * frame.value!.offsetWidth) / box.width;
  return Math.min(to, Math.max(from, x.value.invert(place).getTime()));
};
/** Where the user began to drag. */
const dragged = ref<number>();
/** A click moves the mouse a little too. */
const leastDragged = 6;
const selection = computed(() => {
  if (dragged.value === undefined || pointed.value === undefined) return undefined;
  const [start, end] = [x.value(dragged.value), x.value(pointed.value)].sort((first, second) => first - second) as [number, number];
  return end - start < leastDragged ? undefined : { start, end };
});

function begin(event: PointerEvent) {
  const time = timeAt(event);
  pointed.value = time;
  // A finger that moves sideways reads the drawing, and one that moves up or down scrolls.
  if (event.pointerType === "touch" || event.button !== 0 || !canZoom.value) return;
  // Not from `pointed`, which has the new value only when the parent has been drawn again.
  dragged.value = time;
  (event.currentTarget as Element).setPointerCapture(event.pointerId);
}
function end() {
  const marked = selection.value;
  dragged.value = undefined;
  if (marked) emit("mark", x.value.invert(marked.start).getTime(), x.value.invert(marked.end).getTime());
}
function leave() {
  if (dragged.value === undefined) pointed.value = undefined;
}
function turn(event: WheelEvent) {
  if (!event.ctrlKey || !canZoom.value) return;
  event.preventDefault();
  emit("zoom", Math.exp(Math.max(-100, Math.min(100, event.deltaY)) / 250), timeAt(event));
}

function press(event: KeyboardEvent) {
  const around = pointed.value ?? to;
  const step = (to - from) / 100;
  if (canZoom.value && (event.key === "+" || event.key === "-")) emit("zoom", event.key === "+" ? 0.5 : 2, around);
  else if (event.key === "Escape" && pointed.value !== undefined) pointed.value = undefined;
  else if (event.key === "ArrowLeft" || event.key === "ArrowRight") pointed.value = Math.min(to, Math.max(from, around + (event.key === "ArrowLeft" ? -step : step)));
  else return;
  event.preventDefault();
}
const id = useId();
</script>

<template>
  <div ref="frame" class="frame">
    <svg
      :width="width"
      :height="bottom + axisHeight"
      role="slider"
      tabindex="0"
      :aria-label="`The drawing. The arrow keys read it${canZoom ? ', and plus and minus zoom' : ''}`"
      :aria-valuemin="from"
      :aria-valuemax="to"
      :aria-valuenow="pointed ?? to"
      :aria-valuetext="momentText(pointed ?? to)"
      @pointerdown="begin"
      @pointermove="(event) => (pointed = timeAt(event))"
      @pointerup="end"
      @pointercancel="dragged = undefined"
      @pointerleave="leave"
      @blur="pointed = undefined"
      @wheel="turn"
      @keydown="press"
    >
      <defs>
        <pattern :id="id" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="6" class="hatch" /></pattern>
        <clipPath :id="`${id}-inside`"><rect :x="left" y="0" :width="Math.max(0, right - left)" :height="bottom" /></clipPath>
      </defs>
      <!-- Something to point at also where nothing is drawn. -->
      <rect class="ground" :width="width" :height="bottom + axisHeight" />

      <line v-for="{ time, place } in midnights" :key="time" class="midnight" :x1="place" :x2="place" :y2="bottom" />

      <g v-for="{ lane, title, top, height, y, ticks } in graphs" :key="lane.key" class="graph" :data-unit="lane.unit">
        <text class="title" :x="left" :y="title">{{ lane.unit || "Numbers" }}</text>
        <g class="axis">
          <g v-for="tick in ticks" :key="tick.value">
            <line :x1="left" :x2="right" :y1="tick.place" :y2="tick.place" />
            <text :x="left - 8" :y="tick.place" dy="0.32em" text-anchor="end">{{ tick.text }}</text>
          </g>
        </g>
        <rect v-for="gap in lane.unknown" :key="gap.from" class="unknown" :x="x(gap.from)" :y="top" :width="Math.max(1, x(gap.to) - x(gap.from))" :height="height" :fill="`url(#${id})`" />
        <g v-for="output in lane.outputs" :key="output.address" :data-output="output.address" :style="{ color: output.color }" :clip-path="`url(#${id}-inside)`">
          <template v-for="(path, index) in pathsOf(output.spans, x, y)" :key="index">
            <path v-if="path.range" class="range" :d="path.range" />
            <path class="line" :d="path.line" />
          </template>
        </g>
      </g>

      <g v-for="{ output, title, top, height } in rows" :key="output.address" class="row" :data-output="output.address" :style="{ color: output.color }">
        <text class="title" :x="left" :y="title">{{ output.label }} <tspan class="quiet">{{ output.objectName }}</tspan></text>
        <rect class="rail" :x="left" :y="top" :width="Math.max(0, right - left)" :height="height" />
        <rect v-for="gap in output.unknown" :key="gap.from" class="unknown" :x="x(gap.from)" :y="top" :width="Math.max(1, x(gap.to) - x(gap.from))" :height="height" :fill="`url(#${id})`" />
        <template v-if="output.look === 'band'">
          <template v-for="(part, index) in bandPartsOf(output)" :key="index">
            <rect class="part" :x="x(part.from)" :y="top + height * (1 - part.bottom - part.share)" :width="Math.max(1, x(part.to) - x(part.from))" :height="height * part.share" :fill="part.color" />
            <line v-if="part.color !== 'transparent'" class="edge" :x1="x(part.from)" :x2="x(part.from)" :y1="top" :y2="top + height" :stroke="part.color" />
            <text v-if="part.share === 1 && fits(output.textOf(part.value), x(part.to) - x(part.from))" class="inside" :x="x(part.from) + 6" :y="top + height / 2" dy="0.35em">{{ output.textOf(part.value) }}</text>
          </template>
        </template>
        <template v-else>
          <template v-for="(event, index) in output.happenings" :key="index">
            <rect v-if="event.until !== undefined" class="several" :x="x(Math.max(from, event.at))" :y="top" :width="Math.max(2, x(Math.min(to, event.until)) - x(Math.max(from, event.at)))" :height="height" />
            <g v-else class="mark" :transform="`translate(${x(event.at)}, ${top})`"><line :y2="height" /><circle :cy="height / 2" r="4" /></g>
          </template>
        </template>
      </g>

      <g class="axis">
        <line :x1="left" :x2="right" :y1="bottom + 0.5" :y2="bottom + 0.5" />
        <g v-for="tick in times" :key="tick.time" :transform="`translate(${tick.place}, ${bottom})`">
          <line y2="4" />
          <text y="18" text-anchor="middle">{{ tick.text }}</text>
        </g>
      </g>
      <rect v-if="selection" class="selection" :x="selection.start" y="0" :width="selection.end - selection.start" :height="bottom" />
      <line v-if="pointed !== undefined && pointed >= from && pointed <= to" class="pointer" :x1="x(pointed)" :x2="x(pointed)" :y2="bottom" />
    </svg>
  </div>
</template>

<style scoped>
.frame {
  min-width: 0;
  overflow: hidden;
}

svg {
  cursor: crosshair;
  display: block;
  touch-action: pan-y;
  user-select: none;
}

.ground {
  fill: transparent;
}

.hatch {
  stroke: var(--f1-border);
  stroke-width: 1.5;
}

.unknown {
  opacity: 0.4;
}

.axis line {
  stroke: var(--f1-line);
}

.midnight {
  opacity: 0.6;
  stroke: var(--f1-border);
  stroke-dasharray: 2 4;
}

text {
  fill: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-variant-numeric: tabular-nums;
}

.title {
  fill: var(--f1-text);
  font-weight: 600;
}

.title .quiet {
  fill: var(--f1-quiet);
  font-weight: normal;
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

.rail {
  fill: var(--f1-raised);
  opacity: 0.5;
}

/* Pale, so that the text on it can be read whatever the colour is. */
.part {
  opacity: 0.4;
  shape-rendering: crispEdges;
}

.edge {
  stroke-width: 1.5;
}

.inside {
  fill: var(--f1-text);
}

.several {
  fill: currentColor;
  opacity: 0.45;
}

.mark line {
  stroke: currentColor;
  stroke-width: 1.5;
}

.mark circle {
  fill: currentColor;
}

.pointer {
  pointer-events: none;
  stroke: var(--f1-text);
}

.selection {
  fill: var(--f1-accent);
  opacity: 0.25;
  pointer-events: none;
}
</style>

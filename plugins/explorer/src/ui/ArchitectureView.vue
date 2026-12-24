<script setup lang="ts">
/**
 * The drawing of Architecture: owners on the left, programs that own and use in the middle, users on the right, and the lines between
 * them. Values are blue, and what users ask for is green. Everything is drawn in SVG by hand, and each program and each line is a
 * button that a keyboard can reach. The lines and boxes are placed by `layoutArchitecture`, and this component only draws them.
 */
import { computed, onMounted, onUnmounted, ref } from "vue";
import { isLitNow, lineWidthOf, type ArchitectureLayout, type ArchitectureLine, type ArchitectureNode } from "./architecture.ts";

const { layout, lines, apart, selected, showsRequests = true } = defineProps<{
  layout: ArchitectureLayout;
  lines: readonly ArchitectureLine[];
  apart: readonly ArchitectureNode[];
  selected?: string;
  /** Whether the green lines of what users ask for are drawn. */
  showsRequests?: boolean;
}>();
const emit = defineEmits<{ select: [id: string] }>();

/**
 * The time, which moves once a second while the drawing is shown, so that a green line that has just been asked for turns back to
 * normal after a moment. Only this drawing ticks, not the whole Explorer.
 */
const now = ref(Date.now());
let ticker: ReturnType<typeof setInterval> | undefined;
onMounted(() => (ticker = setInterval(() => (now.value = Date.now()), 1000)));
onUnmounted(() => clearInterval(ticker));

const boxes = computed(() => [...layout.boxes.values()]);
/** The lines that are drawn: values always, and the asks only when the switch shows them. */
const drawnLines = computed(() => lines.filter((line) => line.kind === "values" || showsRequests));
const columnWords = { owners: "owns objects", users: "uses objects", both: "owns and uses objects" } as const;

/** The name of a program in the drawing. Lines always end at programs in the drawing, so the name is there. */
function nameOf(id: string): string {
  return layout.boxes.get(id)?.node.name ?? id;
}
function pointsOf(line: ArchitectureLine): string {
  return layout.routes.get(line.id)!.map(({ x, y }) => `${x},${y}`).join(" ");
}
/** What a line says, for a screen reader: what goes from where to where, and how many objects are behind it. */
function labelOf(line: ArchitectureLine): string {
  const objects = `${line.objectIds.length} ${line.objectIds.length === 1 ? "object" : "objects"}`;
  return line.kind === "values"
    ? `Values from ${nameOf(line.ownerId)} to ${nameOf(line.userId)}, ${objects}`
    : `Requests from ${nameOf(line.userId)} to ${nameOf(line.ownerId)}, ${objects}`;
}
/** What a program is in the drawing, for a screen reader. */
function boxLabelOf(id: string): string {
  const box = layout.boxes.get(id)!;
  const missing = box.node.isMissing ? ", should be running but is not connected" : "";
  return `${box.node.name}, ${columnWords[box.node.column]}${missing}`;
}
</script>

<template>
  <div class="architecture">
    <p class="legend">Blue: values that an owner sends to a user. Green: what a user asks its owner for. Select a program or a line to see what is behind it.</p>
    <div class="drawing">
      <svg :viewBox="`0 0 ${layout.width} ${layout.height}`" :width="layout.width" :height="layout.height" role="group" aria-label="Who uses whose objects">
        <g v-for="line in drawnLines" :key="line.id" class="line" :class="[line.kind, { selected: selected === line.id, lit: isLitNow(line, now) }]">
          <polyline :points="pointsOf(line)" fill="none" :stroke-width="lineWidthOf(line)" />
          <g
            role="button"
            tabindex="0"
            :aria-label="labelOf(line)"
            :aria-pressed="selected === line.id"
            @click="emit('select', line.id)"
            @keydown.enter.prevent="emit('select', line.id)"
            @keydown.space.prevent="emit('select', line.id)"
          >
            <polyline :points="pointsOf(line)" class="hit" fill="none" stroke-width="12" />
          </g>
        </g>
        <g
          v-for="box in boxes"
          :key="box.node.id"
          class="program"
          :class="{ selected: selected === box.node.id, missing: box.node.isMissing }"
          role="button"
          tabindex="0"
          :aria-label="boxLabelOf(box.node.id)"
          :aria-pressed="selected === box.node.id"
          @click="emit('select', box.node.id)"
          @keydown.enter.prevent="emit('select', box.node.id)"
          @keydown.space.prevent="emit('select', box.node.id)"
        >
          <rect :x="box.x" :y="box.y" :width="box.width" :height="box.height" rx="6" />
          <text :x="box.x + 12" :y="box.y + 22">{{ box.node.name }}</text>
          <text :x="box.x + 12" :y="box.y + 40" class="sub">
            {{ box.node.isMissing ? "Should be running" : `${box.node.ownedCount} owned` }}
          </text>
        </g>
      </svg>
    </div>

    <section v-if="apart.length > 0" class="apart">
      <h3>Without any line</h3>
      <ul>
        <li v-for="node in apart" :key="node.id">
          <button type="button" class="quiet" :aria-pressed="selected === node.id" @click="emit('select', node.id)">{{ node.name }}</button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.architecture {
  padding: 0.75rem 1rem;
}

.legend {
  margin: 0 0 0.75rem;
  color: var(--f1-quiet);
}

/* On a phone the drawing keeps its size and is scrolled sideways, so that the lines stay where they are. */
.drawing {
  overflow-x: auto;
}

svg {
  display: block;
  font: inherit;
}

.line polyline:not(.hit) {
  stroke: #2563eb;
  stroke-linejoin: round;
  opacity: 0.75;
}

.line.asks polyline:not(.hit) {
  stroke: #16a34a;
}

.line.asks.lit polyline:not(.hit) {
  stroke: #22c55e;
  opacity: 1;
}

.line.selected polyline:not(.hit) {
  opacity: 1;
}

.line g,
.line polyline.hit {
  cursor: pointer;
}

.line polyline.hit {
  stroke: transparent;
}

.program rect {
  fill: var(--f1-surface, #fff);
  stroke: var(--f1-quiet, #888);
  stroke-width: 1.2;
  cursor: pointer;
}

.program.selected rect {
  stroke-width: 2.5;
}

.program.missing rect {
  stroke: #b45309;
  stroke-dasharray: 5 3;
}

.program text {
  fill: currentColor;
  font-size: 14px;
  pointer-events: none;
}

.program text.sub {
  font-size: 12px;
  fill: var(--f1-quiet, #666);
}

.apart {
  margin-top: 1rem;
}

.apart h3 {
  margin: 0 0 0.25rem;
  font-size: 1em;
}

.apart ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>

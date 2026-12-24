<script setup lang="ts">
/**
 * The drawing of Architecture: owners on the left, programs that own and use in the middle, users on the right, and the lines between
 * them. Values are blue, what users ask for is green, and a line to the selected object is purple. A program can be opened to show
 * what is inside it. Everything is drawn in SVG by hand, and each program, line and object is a button that a keyboard can reach. The
 * placement comes from `layoutArchitecture`, and this component only draws it.
 */
import { computed, onMounted, onUnmounted, ref } from "vue";
import {
  boxHeight,
  isLitNow,
  itemHeight,
  linesOfObject,
  lineWidthOf,
  portsOfObject,
  type ArchitectureBox,
  type ArchitectureLayout,
  type ArchitectureLine,
  type ArchitectureNode,
} from "./architecture.ts";

const { layout, lines, apart, selected, selectedObjectId, panelClientId, showsRequests = true } = defineProps<{
  layout: ArchitectureLayout;
  lines: readonly ArchitectureLine[];
  apart: readonly ArchitectureNode[];
  /** What is selected: a program, a line, or an object inside a program, as the address names it. */
  selected?: string;
  /** The object inside a program that is selected, if one is. Its lines are drawn purple. */
  selectedObjectId?: string;
  /**
   * The client of this browser. The panel of the Explorer follows the selected object, so this client is not counted as a user of it,
   * and "nobody uses it" is said when no other client does.
   */
  panelClientId?: string;
  /** Whether the green lines of what users ask for are drawn. */
  showsRequests?: boolean;
}>();
const emit = defineEmits<{ select: [id: string]; toggle: [id: string] }>();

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
const drawnLines = computed(() => lines.filter((line) => line.type === "values" || showsRequests));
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
  return line.type === "values"
    ? `Values from ${nameOf(line.ownerId)} to ${nameOf(line.userId)}, ${objects}`
    : `Requests from ${nameOf(line.userId)} to ${nameOf(line.ownerId)}, ${objects}`;
}
/** What a program is in the drawing, for a screen reader. */
function boxLabelOf(box: ArchitectureBox): string {
  const missing = box.node.isMissing ? ", should be running but is not connected" : "";
  return `${box.node.name}, ${columnWords[box.node.column]}${missing}`;
}
/** The row of an object inside a program, below the title of the program. */
function itemY(box: ArchitectureBox, index: number): number {
  return box.y + boxHeight + index * itemHeight;
}
/** The lines that carry the selected object. Only these are drawn in full while an object is selected. */
const objectLines = computed(() => (selectedObjectId === undefined ? [] : linesOfObject(lines, selectedObjectId).filter(({ userId }) => userId !== panelClientId)));
const carriedIds = computed(() => new Set(objectLines.value.map(({ id }) => id)));
/** Dots move along the lines of the object, unless the device asks for less motion. */
const reducesMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The route of a line as the path that an animated dot follows. */
function pathOfLine(line: ArchitectureLine): string {
  return "M " + layout.routes.get(line.id)!.map(({ x, y }) => `${x},${y}`).join(" L ");
}
/** Where the ports of the selected object are written on a line: at the middle corner of its route. */
function portLabelOf(line: ArchitectureLine): { x: number; y: number; text: string } {
  const route = layout.routes.get(line.id)!;
  const corner = route[Math.floor(route.length / 2)]!;
  return { x: corner.x + 4, y: corner.y - 6, text: portsOfObject(line, selectedObjectId!).join(", ") };
}
</script>

<template>
  <div class="architecture">
    <p class="legend">
      Blue: values that an owner sends to a user. Green: what a user asks its owner for. Select a program or a line to see what is behind it.
    </p>
    <p v-if="selectedObjectId !== undefined && objectLines.length === 0" class="nobody" role="status">Nobody uses {{ selectedObjectId }} now.</p>
    <div v-if="boxes.length > 0" class="drawing">
      <svg :viewBox="`0 0 ${layout.width} ${layout.height}`" :width="layout.width" :height="layout.height" role="group" aria-label="Who uses whose objects">
        <g
          v-for="line in drawnLines"
          :key="line.id"
          class="line"
          :class="[line.type, { selected: selected === line.id, lit: isLitNow(line, now), related: carriedIds.has(line.id), dimmed: selectedObjectId !== undefined && !carriedIds.has(line.id) }]"
        >
          <polyline :points="pointsOf(line)" fill="none" :stroke-width="lineWidthOf(line)" />
          <template v-if="carriedIds.has(line.id)">
            <circle v-if="!reducesMotion" r="3.5" class="dot">
              <animateMotion :path="pathOfLine(line)" dur="2.5s" repeatCount="indefinite" />
            </circle>
            <text class="ports" :x="portLabelOf(line).x" :y="portLabelOf(line).y">{{ portLabelOf(line).text }}</text>
          </template>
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
          :aria-label="boxLabelOf(box)"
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
          <!-- Opening is a button of its own, so that it does not also select the program. -->
          <g
            v-if="box.node.usedCount > 0"
            class="toggle"
            role="button"
            tabindex="0"
            :aria-label="box.node.inside === undefined ? `Show what is inside ${box.node.name}` : `Close ${box.node.name}`"
            :aria-expanded="box.node.inside !== undefined"
            @click.stop="emit('toggle', box.node.id)"
            @keydown.enter.prevent.stop="emit('toggle', box.node.id)"
            @keydown.space.prevent.stop="emit('toggle', box.node.id)"
          >
            <text :x="box.x + box.width - 14" :y="box.y + 22" text-anchor="end">{{ box.node.inside === undefined ? "▸" : "▾" }}</text>
          </g>
          <template v-if="box.node.inside !== undefined">
            <g
              v-for="(item, index) in box.node.inside.items"
              :key="item.objectId"
              class="item"
              :class="{ selected: selectedObjectId === item.objectId }"
              role="button"
              tabindex="0"
              :aria-label="`${item.objectId}, inside ${box.node.name}`"
              :aria-pressed="selectedObjectId === item.objectId"
              @click.stop="emit('select', `item:${item.objectId}`)"
              @keydown.enter.prevent.stop="emit('select', `item:${item.objectId}`)"
              @keydown.space.prevent.stop="emit('select', `item:${item.objectId}`)"
            >
              <text :x="box.x + 16 + item.depth * 12" :y="itemY(box, index) + 13">{{ item.objectId }}</text>
            </g>
            <text
              v-if="box.node.inside.otherCount > 0"
              :x="box.x + 16"
              :y="itemY(box, box.node.inside.items.length) + 13"
              class="sub"
            >
              and {{ box.node.inside.otherCount }} owned, not in use
            </text>
          </template>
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

.line.related polyline:not(.hit) {
  stroke: #7c3aed;
  opacity: 1;
}

.line.dimmed polyline:not(.hit) {
  opacity: 0.15;
}

.line .dot {
  fill: #7c3aed;
}

.line text.ports {
  fill: #7c3aed;
  font-size: 12px;
  pointer-events: none;
}

.nobody {
  margin: 0 0 0.5rem;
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

.toggle {
  cursor: pointer;
}

.toggle text {
  pointer-events: all;
}

.item {
  cursor: pointer;
}

.item text {
  font-size: 13px;
  pointer-events: all;
}

.item.selected text {
  font-weight: 600;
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

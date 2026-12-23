<script setup lang="ts">
// PROTOTYPE D: who uses what. A line goes from the owner of objects to whoever subscribes to them, and F1 is not drawn, since all of it
// passes through F1. On the left are those who only own, in the middle those who do both, and on the right those who only subscribe.
import { computed, ref } from "vue";
import { connections, inside, showsAsked, nameOfEnd, opened, programOf, unitOfObject, unitsOf } from "./connections.ts";
import type { Line } from "./connections.ts";
import { programs, subscribed, type MadeUpObject, type Program } from "./made-up.ts";
import { useSize } from "./use-size.ts";

const { object, selected, unit } = defineProps<{ object?: MadeUpObject; selected?: string; unit?: string }>();
const emit = defineEmits<{ select: [name: string]; between: [from: string, to: string]; inside: [unit: string] }>();
const area = ref<HTMLElement | null>(null);
const size = useSize(area);
const gap = 14, closedHeight = 52, unitHeight = 25, top = 40;

const heightOf = ({ name }: Program) => (opened.has(name) ? closedHeight + unitsOf(name).length * unitHeight + 6 : closedHeight);
const owners = computed(() => new Set(connections.value.map(({ from }) => programOf(from))));
const users = computed(() => new Set(connections.value.map(({ to }) => programOf(to))));
const isNarrow = computed(() => size.width < 620);
const boxWidth = computed(() => (isNarrow.value ? 112 : Math.min(215, size.width * 0.25)));

/** The columns from left to right. Each is sorted by where its lines come from, so that fewer of them cross. */
const layout = computed(() => {
  const connected = programs.value.filter(({ name }) => owners.value.has(name) || users.value.has(name));
  const columns = [
    connected.filter(({ name }) => !users.value.has(name)),
    connected.filter(({ name }) => owners.value.has(name) && users.value.has(name)),
    connected.filter(({ name }) => !owners.value.has(name)),
  ].filter((column) => column.length > 0);
  // Lines from the first column to the last pass above the middle one. Behind its boxes, they would look as if they came from there.
  const passing = columns.length < 3 ? [] : connections.value.filter(({ from, to }) => columns[0]!.some(({ name }) => name === programOf(from)) && columns[2]!.some(({ name }) => name === programOf(to)));
  const laneHeight = connections.value.length <= 17 ? 17 : 8;
  const corridor = passing.length > 0 ? passing.length * laneHeight + 8 : 0;
  const tall = (column: Program[]) => column.reduce((sum, one) => sum + heightOf(one) + gap, -gap) + (column === columns[1] ? corridor : 0);
  const height = Math.max(...columns.map(tall), 200);
  const width = Math.max(size.width - 24, boxWidth.value * 3 + 60);
  const boxes = new Map<string, { program: Program; x: number; y: number; height: number }>();
  let corridorTop = 0;
  columns.forEach((column, index) => {
    const x = columns.length === 1 ? 0 : (index / (columns.length - 1)) * (width - boxWidth.value);
    const weight = ({ name }: Program) => {
      const from = connections.value.filter(({ to }) => programOf(to) === name).flatMap((one) => boxes.get(programOf(one.from))?.y ?? []);
      return from.length > 0 ? from.reduce((sum, y) => sum + y, 0) / from.length : 0;
    };
    let y = top + (height - tall(column)) / 2 + (index === 1 ? corridor : 0);
    if (index === 1) corridorTop = y - corridor;
    for (const program of index === 0 ? column.toSorted((a, b) => b.owns - a.owns) : column.toSorted((a, b) => weight(a) - weight(b))) {
      boxes.set(program.name, { program, x, y, height: heightOf(program) });
      y += heightOf(program) + gap;
    }
  });
  const yIn = (end: string) => {
    const box = boxes.get(programOf(end))!;
    const place = unitsOf(programOf(end)).findIndex(({ id }) => id === end);
    return box.y + (opened.has(programOf(end)) ? closedHeight + (place + 0.5) * unitHeight : closedHeight / 2);
  };
  const lanes = new Map(passing.toSorted((a, b) => yIn(a.to) - yIn(b.to) || yIn(a.from) - yIn(b.from) || b.kind.localeCompare(a.kind)).map(({ kind, from, to }, index) => [`${kind}${from}>${to}`, { index, y: corridorTop + (index + 0.5) * laneHeight }]));
  return { boxes, lanes, middleX: (width - boxWidth.value) / 2, width, height: height + top + 8 };
});
const idle = computed(() => programs.value.filter(({ name }) => !layout.value.boxes.has(name)));

function yOf(end: string) {
  const box = layout.value.boxes.get(programOf(end))!;
  const index = unitsOf(programOf(end)).findIndex(({ id }) => id === end);
  return index === -1 ? box.y + closedHeight / 2 : box.y + closedHeight + (index + 0.5) * unitHeight;
}
const isActive = ({ from, to, ends }: Line) => {
  if (unit) return ends.has(unit);
  if (object) {
    const owner = unitOfObject[object.id]!;
    return (from === owner || from === programOf(owner)) && !!subscribed[object.id]![programOf(to)];
  }
  return !selected || [from, to].some((end) => programOf(end) === selected);
};
type Point = [x: number, y: number];
/** Every part is a curve with two points that bend it, also a straight one. The same points backwards are then the line in the other direction. */
const pathOf = ([start, ...rest]: Point[]) => `M${start!.join(" ")}C${rest.map((point) => point.join(" ")).join(" ")}`;
const lines = computed(() =>
  connections.value
    .map((line) => {
      const { from, to, kind, count } = line;
      const start = layout.value.boxes.get(programOf(from))!, end = layout.value.boxes.get(programOf(to))!;
      const isAsked = kind === "asks";
      // The two directions lie beside each other.
      const x1 = start.x + boxWidth.value, y1 = yOf(from) + (isAsked ? 8 : -1), y2 = yOf(to) + (isAsked ? 8 : -1);
      const isSameColumn = start.x === end.x;
      const x2 = isSameColumn ? x1 : end.x;
      const lane = layout.value.lanes.get(`${kind}${from}>${to}`);
      const near = layout.value.middleX, far = near + boxWidth.value;
      const bend = isSameColumn ? 60 : (x2 - x1) / 2;
      const points: Point[] = lane
        ? [[x1, y1], [(x1 + near) / 2, y1], [(x1 + near) / 2, lane.y], [near, lane.y], [near, lane.y], [far, lane.y], [far, lane.y], [(far + x2) / 2, lane.y], [(far + x2) / 2, y2], [x2, y2]]
        : [[x1, y1], [x1 + bend, y1], [isSameColumn ? x2 + bend : x2 - bend, y2], [x2, y2]];
      if (isAsked) points.reverse();
      const [tipX, tipY] = points.at(-1)!;
      const pointsLeft = isAsked || isSameColumn;
      points[points.length - 1] = [tipX + (pointsLeft ? 7 : -7), tipY];
      const isFromMiddle = users.value.has(programOf(from));
      const across = isFromMiddle ? (isAsked ? 0.4 : 0.7) : isAsked ? 0.6 : 0.35, down = isFromMiddle ? (isAsked ? 0.36 : 0.78) : isAsked ? 0.65 : 0.28;
      return {
        ...line, key: `${kind}${from}>${to}`, isActive: isActive(line), width: isAsked ? 1.6 : 1.2 + Math.log2(count + 1) * 0.75,
        d: pathOf(points), tip: `M${tipX} ${tipY}l${pointsLeft ? 8 : -8} -4.500v9z`,
        x: lane ? near + boxWidth.value * (0.2 + 0.2 * (lane.index % 4)) : isSameColumn ? x1 + 45 : x1 + (x2 - x1) * across, y: lane ? lane.y : isSameColumn ? (y1 + y2) / 2 : y1 + (y2 - y1) * down,
        label: isAsked ? line.what : object ? subscribed[object.id]![programOf(to)]?.join(", ") : String(count),
      };
    })
    .sort((a, b) => Number(a.isActive) - Number(b.isActive)),
);
/** In an open program, only what the shown lines lead to stays lit. */
const isUnitLit = (id: string) => (!unit && !object) || id === unit || lines.value.some((line) => line.isActive && (line.from === id || line.to === id));
const isChosen = computed(() => !!selected || !!object || !!unit);
const isLit = (name: string) => !isChosen.value || name === selected || name === object?.owner || (!!unit && name === programOf(unit)) || lines.value.some((line) => line.isActive && [line.from, line.to].some((end) => programOf(end) === name));
const showsNumbers = computed(() => isChosen.value || lines.value.length <= 17);
const canOpen = computed(() => Object.keys(inside).filter((name) => layout.value.boxes.has(name)));
const areAllOpen = computed(() => canOpen.value.every((name) => opened.has(name)));
function toggleAll() {
  const open = !areAllOpen.value;
  for (const name of canOpen.value) if (open) opened.add(name); else opened.delete(name);
}
const toggle = (name: string) => (opened.has(name) ? opened.delete(name) : opened.add(name));
</script>

<template>
  <div ref="area" class="area">
    <div class="canvas" :style="{ width: `${layout.width}px`, height: `${layout.height}px` }">
      <button type="button" class="all" @click="toggleAll">{{ areAllOpen ? "Close all" : "Show what is inside" }}</button>
      <div class="legend"><span class="gets">→ gets values</span><label><input v-model="showsAsked" type="checkbox" /> <span class="asks">← asks for something</span></label></div>
      <svg :width="layout.width" :height="layout.height" fill="none">
        <g v-for="line in lines" :key="line.key" :class="[line.kind, { dim: !line.isActive, old: line.kind === 'asks' && line.age > 10 }]" @click="emit('between', line.from, line.to)">
          <title>{{ nameOfEnd(line.to) }} {{ line.kind === "asks" ? `asks ${nameOfEnd(line.from)} for ${line.what}` : `uses ${line.count} of ${nameOfEnd(line.from)}` }}</title>
          <path :d="line.d" stroke="transparent" stroke-width="14" pointer-events="stroke" />
          <path class="line" :d="line.d" :stroke-width="line.width" />
          <path v-if="line.isActive && (line.kind === 'gets' || line.age <= 10)" class="moving" :d="line.d" :stroke-width="line.width + 1.5" stroke-linecap="round" />
          <path class="tip" :d="line.tip" />
        </g>
      </svg>
      <template v-if="showsNumbers"><span v-for="line in lines.filter((one) => one.isActive)" :key="line.key" class="number" :class="line.kind" :style="{ left: `${line.x}px`, top: `${line.y}px` }">{{ line.label }}</span></template>
      <div v-for="{ program, x, y, height } in layout.boxes.values()" :key="program.name" class="box" :class="{ unlit: !isLit(program.name), chosen: selected === program.name }" :style="{ left: `${x}px`, top: `${y}px`, width: `${boxWidth}px`, height: `${height}px` }">
        <div class="head">
          <button type="button" class="quiet name" @click="emit('select', program.name)"><strong>{{ program.title }}</strong><small>{{ [program.owns && `owns ${program.owns}`, program.subscriptions && `uses ${program.subscriptions}`].filter(Boolean).join(" · ") }}</small></button>
          <button v-if="inside[program.name]" type="button" class="quiet open" :aria-label="`${opened.has(program.name) ? 'Close' : 'Open'} ${program.title}`" :title="`${inside[program.name]!.all} ${inside[program.name]!.word}`" @click="toggle(program.name)">{{ opened.has(program.name) ? "−" : "+" }}</button>
        </div>
        <ul v-if="opened.has(program.name)"><li v-for="one in unitsOf(program.name)" :key="one.id"><button type="button" class="quiet unit" :class="{ unlit: !isUnitLit(one.id) }" :aria-pressed="unit === one.id" @click="emit('inside', one.id)">{{ one.name }}</button></li></ul>
      </div>
    </div>
    <div v-if="idle.length > 0 && !isChosen" class="idle"><h2>Nobody uses these now, and they use nothing</h2><button v-for="one in idle" :key="one.name" type="button" :class="{ problem: one.problem && !one.isAway }" @click="emit('select', one.name)">{{ one.title }}<small v-if="one.problem">{{ one.isAway ? "Not connected" : "Not running" }}</small></button></div>
  </div>
</template>

<style scoped>
.area { box-sizing: border-box; height: 100%; overflow: auto; padding: 0.5rem 12px 3rem; }
.canvas { position: relative; }
.all { left: 0; position: absolute; top: 0; z-index: 1; }
svg { display: block; left: 0; position: absolute; top: 0; }
g { cursor: pointer; transition: opacity 0.15s; }
.dim { opacity: 0.12; }
.line { stroke: color-mix(in srgb, var(--f1-accent), var(--f1-surface) 45%); }
g:hover .line { stroke: var(--f1-accent); }
.tip { fill: var(--f1-accent); }
.asks { --f1-accent: var(--f1-good); }
.old .line, .old .tip { opacity: 0.75; }
.legend { align-items: center; display: flex; font-size: 0.8rem; gap: 0.6rem; height: var(--f1-control); left: 11rem; position: absolute; top: 0; z-index: 1; }
.legend span { color: var(--f1-accent); }
.number.asks { border-color: var(--f1-good); }
.unit { border-radius: 0; box-sizing: border-box; display: block; font-size: 0.8rem; height: 25px; line-height: 23px; min-height: 0; overflow: hidden; padding: 0 0.6rem; text-align: left; text-overflow: ellipsis; white-space: nowrap; width: 100%; }
.unit[aria-pressed="true"] { background: var(--f1-selected); }
.moving { animation: move 1.6s linear infinite; stroke: var(--f1-accent); stroke-dasharray: 0.1 27.9; }
@keyframes move { from { stroke-dashoffset: 28; } to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) { .moving { animation: none; } }
.number { background: var(--f1-surface); border: 1px solid var(--f1-border); border-radius: 1rem; font-size: 0.7rem; line-height: 1.3; padding: 0 0.4rem; pointer-events: none; position: absolute; transform: translate(-50%, -50%); white-space: nowrap; }
.box { background: var(--f1-frame); border: 1px solid var(--f1-border); border-radius: 0.6rem; box-sizing: border-box; overflow: hidden; position: absolute; transition: opacity 0.15s; }
.unlit { opacity: 0.35; }
.chosen { background: var(--f1-selected); border-color: var(--f1-accent); }
.head { display: flex; height: 50px; }
.name { display: flex; flex: 1; flex-direction: column; justify-content: center; line-height: 1.3; min-width: 0; padding: 0 0.6rem; text-align: left; }
.name > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.open { font-size: 1.1rem; padding: 0 0.6rem; }
small { color: var(--f1-quiet); }
ul { border-top: 1px solid var(--f1-border); list-style: none; margin: 0; padding: 0; }
li { height: 25px; }
.idle { margin-top: 1rem; }
.idle button { margin: 0 0.5rem 0.5rem 0; }
.idle small { margin-left: 0.5rem; }
.problem, .problem small { border-color: var(--f1-bad); color: var(--f1-bad); }
@media (max-width: 700px) { .open { padding: 0 0.35rem; } .name { padding: 0 0.35rem; } }
</style>

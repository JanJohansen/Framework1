<script setup lang="ts">
/** The team: who may give work to whom, who works, and work on its way. */
import { computed, onMounted, onUnmounted, ref } from "vue";
import { at, entries, entriesOf, member, open, selectMember, state, statusOf } from "./player.ts";
import { lines, members, type MemberId } from "./story.ts";

const width = 178;
/** In shares of the room between the nodes at the edges. */
const places: Record<MemberId, [number, number]> = { you: [0, 0.5], pm: [0.29, 0.5], dev1: [0.64, 0], dev2: [0.64, 1], test1: [1, 0.5] };
const box = ref<HTMLElement>();
const size = ref({ width: 900, height: 300 });
const watching = new ResizeObserver(([entry]) => (size.value = { width: entry!.contentRect.width, height: entry!.contentRect.height }));
onMounted(() => watching.observe(box.value!));
onUnmounted(() => watching.disconnect());

const widthOf = (id: MemberId) => (id === "you" ? 136 : width);
const middle = (id: MemberId) => {
  const [across, down] = places[id];
  const [left, right] = [16 + widthOf("you") / 2, size.value.width - 16 - width / 2];
  return { x: left + across * (right - left), y: 62 + down * (size.value.height - 124) };
};
/** Between the sides of two nodes. */
function ends(from: MemberId, to: MemberId) {
  const [a, b] = [middle(from), middle(to)];
  const way = a.x < b.x ? 1 : -1;
  return { x1: a.x + (way * widthOf(from)) / 2 + way * 4, y1: a.y, x2: b.x - (way * widthOf(to)) / 2 - way * 4, y2: b.y };
}
const travels = computed(() =>
  entries.value.flatMap(({ id, travel, start }) => {
    const share = (at.value - start) / 3;
    if (!travel || share > 1.4) return [];
    const { x1, y1, x2, y2 } = ends(travel.from, travel.to);
    const now = Math.min(1, share);
    return [{ id, ...travel, x: x1 + now * (x2 - x1), y: y1 + now * (y2 - y1) }];
  }),
);
const isBusy = (from: MemberId, to: MemberId) => travels.value.some((travel) => (travel.from === from && travel.to === to) || (travel.from === to && travel.to === from));
const taskOf = (id: MemberId) => state.value.tasks[state.value.current[id] ?? 0];
</script>

<template>
  <div ref="box" class="graph">
    <svg aria-hidden="true">
      <defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 8 4 0 8z" /></marker></defs>
      <line v-for="{ from, to, isBothWays } in lines" :key="from + to" v-bind="ends(from, to)" :class="{ busy: isBusy(from, to) }" marker-end="url(#tip)" :marker-start="isBothWays ? 'url(#tip)' : undefined" />
    </svg>
    <button
      v-for="{ id, name, harness, model } in members"
      :key="id"
      type="button"
      class="node"
      :class="[id === 'you' && open.length ? 'waiting' : statusOf(id).split(' ')[0]!.toLowerCase(), { selected: member === id }]"
      :aria-pressed="member === id"
      :style="{ left: `${middle(id).x}px`, top: `${middle(id).y}px`, width: `${widthOf(id)}px` }"
      @click="selectMember(id)"
    >
      <b>{{ name }}</b>
      <small v-if="harness">{{ harness }}, {{ model }}</small>
      <span class="status"><i />{{ id !== "you" ? statusOf(id) : open.length ? `${open.length} waiting` : "Nothing waits" }}</span>
      <span v-if="taskOf(id)" class="task">{{ taskOf(id)!.id }} {{ taskOf(id)!.title }}</span>
      <small v-if="statusOf(id) === 'Working'" class="doing">{{ entriesOf(id).at(-1)?.title }}</small>
    </button>
    <span v-for="{ id, x, y, label } in travels" :key="id" class="travel" :style="{ left: `${x}px`, top: `${y}px` }">{{ label }}</span>
  </div>
</template>

<style scoped>
.graph { background: radial-gradient(var(--f1-line) 1px, transparent 1.5px) 0 0 / 20px 20px; flex: 1; min-height: 0; overflow: hidden; position: relative; }
svg { height: 100%; position: absolute; width: 100%; }
line { stroke: var(--f1-border); stroke-width: 1.5; }
line.busy { stroke: var(--f1-series-7); stroke-width: 3; }
marker path { fill: var(--f1-border); }
.node { --edge: var(--f1-border); background: var(--f1-card); border: 1px solid var(--edge); box-shadow: var(--f1-shadow-node); display: grid; font-weight: 400; gap: 0.1rem; line-height: 1.3; max-width: none; padding: 0.45rem 0.65rem; position: absolute; text-align: left; translate: -50% -50%; }
.node:hover:enabled { background: var(--f1-raised); }
.node.selected { background: var(--f1-selected); outline: 2px solid var(--f1-accent); outline-offset: 2px; }
.working { --edge: var(--f1-good); }
.waiting { --edge: var(--f1-warning); }
.asks { --edge: var(--f1-series-7); }
.stopped { --edge: var(--f1-bad); }
.status { align-items: center; display: flex; gap: 0.35rem; }
.status i { background: var(--edge); border-radius: 50%; height: 0.6rem; width: 0.6rem; }
.working .status i { animation: pulse 1.4s infinite alternate; }
.waiting .status { color: var(--f1-warning); font-weight: 650; }
small { color: var(--f1-quiet); }
.task { font-weight: 550; }
.task, .doing, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.travel { background: var(--f1-series-7); border-radius: 1rem; color: #0d0820; font-weight: 700; min-width: 1.1rem; padding: 0.1rem 0.5rem; pointer-events: none; position: absolute; text-align: center; translate: -50% -50%; }
@keyframes pulse { to { opacity: 0.35; } }
</style>

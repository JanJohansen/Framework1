<script setup lang="ts">
/** The team as a graph: who may give work to whom, who works or waits, and work on its way from one to another. The person is a part of it. */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { person, type TeamMember, type TeamPlan } from "../types/own-types.ts";
import { linesIn, placesIn } from "./graph-places.ts";
import { keyOf, statusNames, type ShownAgent } from "./use-agents.ts";
import { partsOfModel } from "@f1/model-providers-sdk";
import { numberOf, type ShownRequest, type ShownTask } from "./use-teams.ts";

const { plan, members, agents, tasks, requests, waiting, waitingAgents } = defineProps<{
  plan: TeamPlan;
  members: readonly TeamMember[];
  agents: readonly ShownAgent[];
  tasks: readonly ShownTask[];
  requests: readonly ShownRequest[];
  /** How many things wait for the person. */
  waiting: number;
  /** The IDs of the agents that do not go on before the person has done something. */
  waitingAgents: ReadonlySet<string>;
  /** The key of an agent, or `person`. */
  selected?: string;
}>();
const emit = defineEmits<{ select: [key: string] }>();

const [nodeWidth, nodeHeight, edge] = [178, 108, 12];
/** How long work is on its way, in milliseconds. */
const travelTime = 1600;
const box = ref<HTMLElement>();
const room = ref({ width: 900, height: 300 });
const measuring = new ResizeObserver(([size]) => (room.value = { width: size!.contentRect.width, height: size!.contentRect.height }));
onMounted(() => measuring.observe(box.value!));
onBeforeUnmount(() => measuring.disconnect());

const places = computed(() => placesIn(plan, members));
/** It is scrolled when there is too little room for it. */
const size = computed(() => ({ width: Math.max(room.value.width, places.value.steps * (nodeWidth + 40)), height: Math.max(room.value.height, places.value.rows * (nodeHeight + 10)) }));
const nodes = computed(() => places.value.nodes.map(({ id, across, down }) => {
  const agent = agents.find((each) => each.id === id);
  const job = tasks.find(({ member }) => member === id) ?? requests.find(({ member }) => member === id);
  const isWaiting = id === person ? waiting > 0 : waitingAgents.has(id);
  return {
    id, agent, job, isWaiting,
    key: id === person ? person : keyOf(id),
    name: id === person ? "You" : (agent?.name ?? "An agent"),
    state: isWaiting ? "waiting" : (agent?.status ?? "free"),
    status: id === person ? (waiting === 0 ? "Nothing waits" : waiting === 1 ? "1 thing waits" : `${waiting} things wait`) : isWaiting ? "Waits for you" : agent ? statusNames[agent.status] : "Not running",
    x: edge + nodeWidth / 2 + across * (size.value.width - nodeWidth - 2 * edge),
    y: down * size.value.height,
  };
}));
const lines = computed(() => linesIn(plan, members));

/** Between the sides of two nodes. */
function ends(from: string, to: string) {
  const [first, second] = [from, to].map((id) => nodes.value.find((node) => node.id === id));
  if (!first || !second) return undefined;
  const way = Math.sign(second.x - first.x);
  return { x1: first.x + way * (nodeWidth / 2 + 3), y1: first.y, x2: second.x - way * (nodeWidth / 2 + 3), y2: second.y };
}
const drawn = computed(() => lines.value.flatMap(({ from, to }) => {
  const between = ends(from, to);
  const isBusy = travels.value.some((travel) => (travel.from === from && travel.to === to) || (travel.from === to && travel.to === from));
  return between ? [{ key: `${from} ${to}`, between, isBusy }] : [];
}));

interface Travel {
  readonly number: number;
  readonly from: string;
  readonly to: string;
  readonly label: string;
}
const travels = ref<readonly Travel[]>([]);
let sent = 0;
const timers = new Set<ReturnType<typeof setTimeout>>();
onBeforeUnmount(() => timers.forEach(clearTimeout));
function travel(from: string, to: string, label: string) {
  const number = ++sent;
  travels.value = [...travels.value, { number, from, to, label }];
  const timer = setTimeout(() => {
    timers.delete(timer);
    travels.value = travels.value.filter((each) => each.number !== number);
  }, travelTime);
  timers.add(timer);
}
/** Who has each task and user request, or had it last. */
const holders = new Map<string, string>();
let isFirst = true;
watch(() => [...tasks, ...requests].map((job) => ({ id: job.id, label: numberOf(job.key), maker: "madeBy" in job ? job.madeBy : person, member: job.member, isForPerson: "column" in job && plan.columns.find(({ key }) => key === job.column)?.type === "approve" })), (jobs) => {
  for (const { id, label, maker, member, isForPerson } of jobs) {
    const before = holders.get(id) ?? maker;
    const now = member ?? (isForPerson ? person : before);
    holders.set(id, now);
    // When the page is opened, everything is where it is.
    if (!isFirst && now !== before) travel(before, now, label);
  }
  isFirst = false;
}, { immediate: true });
const styleOf = ({ from, to }: Travel) => {
  const way = ends(from, to);
  return way ? { "--x1": `${way.x1}px`, "--y1": `${way.y1}px`, "--x2": `${way.x2}px`, "--y2": `${way.y2}px` } : { display: "none" };
};
</script>

<template>
  <div ref="box" class="graph">
    <div class="inside" :style="{ width: `${size.width}px`, height: `${size.height}px` }">
      <svg aria-hidden="true">
        <defs><marker id="agent-line-end" viewBox="0 0 8 8" refX="7" refY="4" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto"><path d="M0 0 8 4 0 8z" /></marker></defs>
        <line v-for="{ key, between, isBusy } in drawn" :key="key" v-bind="between" :class="{ busy: isBusy }" marker-end="url(#agent-line-end)" />
      </svg>
      <button v-for="node in nodes" :key="node.id" type="button" class="node" :class="[node.state, { selected: node.key === selected }]" :aria-pressed="node.key === selected" :style="{ left: `${node.x}px`, top: `${node.y}px`, width: `${nodeWidth}px` }" @click="emit('select', node.key)">
        <b>{{ node.name }}</b>
        <small v-if="node.agent?.model">{{ partsOfModel(node.agent.model).model.split("/").at(-1) }}</small>
        <span class="status"><i />{{ node.status }}</span>
        <span v-if="node.job" class="given">{{ "column" in node.job ? "Task" : "User request" }} {{ numberOf(node.job.key) }} {{ node.job.name }}</span>
        <small v-if="node.state === 'working' && node.agent?.doing">{{ node.agent.doing }}</small>
      </button>
      <span v-for="each in travels" :key="each.number" class="travel" aria-hidden="true" :style="styleOf(each)">{{ each.label }}</span>
    </div>
  </div>
</template>

<style scoped>
.graph { background: radial-gradient(var(--f1-line) 1px, transparent 1.5px) 0 0 / 20px 20px; border-top: 1px solid var(--f1-line); flex: 1; min-height: 14rem; overflow: auto; }
.inside { overflow: hidden; position: relative; }
svg { height: 100%; position: absolute; width: 100%; }
line { stroke: var(--f1-border); stroke-width: 1.5; }
line.busy { stroke: var(--f1-series-7); stroke-width: 3; }
marker path { fill: var(--f1-border); }
.node { --edge: var(--f1-border); background: var(--f1-card); border: 1px solid var(--edge); display: grid; font-weight: 400; gap: calc(var(--f1-step) * 0.5); grid-template-columns: minmax(0, 1fr); line-height: 1.3; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 2.5); position: absolute; text-align: left; translate: -50% -50%; }
.node:hover:enabled { background: var(--f1-raised); }
.node.selected { background: var(--f1-selected); outline: 2px solid var(--f1-accent); outline-offset: 2px; }
.working { --edge: var(--f1-good); }
.waiting { --edge: var(--f1-warning); }
.stopped { --edge: var(--f1-bad); }
.status { align-items: center; display: flex; gap: calc(var(--f1-step) * 1.5); }
.status i { background: var(--edge); border-radius: 50%; height: 0.6rem; width: 0.6rem; }
.working .status i { animation: pulse 1.4s infinite alternate; }
.waiting .status { color: var(--f1-warning); font-weight: 650; }
small { color: var(--f1-quiet); }
.given { font-weight: 550; }
.given, small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.travel { animation: travel 1.5s ease-in-out both; background: var(--f1-series-7); border-radius: 100vmax; color: var(--f1-on-severity); font-weight: 700; left: 0; min-width: 1.1rem; padding: calc(var(--f1-step) * 0.5) calc(var(--f1-step) * 2); pointer-events: none; position: absolute; text-align: center; top: 0; }
@keyframes travel {
  from { transform: translate(var(--x1), var(--y1)) translate(-50%, -50%); }
  to { transform: translate(var(--x2), var(--y2)) translate(-50%, -50%); }
}
@keyframes pulse { to { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) {
  .travel { display: none; }
  .working .status i { animation: none; }
}
</style>

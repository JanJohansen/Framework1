<script setup lang="ts">
/** Who did what and when, with a row for each agent. It is moved by dragging or with the wheel, and zoomed with Ctrl and the wheel or the buttons. */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { clockText, momentText, tickText } from "@f1/sdk";
import type { BriefEntry } from "../types/own-types.ts";
import type { ShownAgent } from "./use-agents.ts";
import { entryTypes } from "./address.ts";
import { endingAt, moved, ticksIn, zoomed, type TimeWindow } from "./time-window.ts";

const { agents, entries, selected, period, follows, now } = defineProps<{
  agents: readonly Pick<ShownAgent, "id" | "name">[];
  entries: readonly BriefEntry[];
  /** The position of the entry that is selected. */
  selected?: number;
  /** The agent whose row is marked. */
  selectedAgent?: string;
  period: TimeWindow;
  /** Whether the period moves along with the time. */
  follows: boolean;
  now: number;
}>();
const emit = defineEmits<{ move: [period: TimeWindow]; follow: []; select: [entry: BriefEntry]; selectAgent: [id: string] }>();

const lanes = ref<HTMLElement>();
const width = ref(800);
const measuring = new ResizeObserver(([size]) => (width.value = size!.contentRect.width || 800));
onMounted(() => measuring.observe(lanes.value!));
onBeforeUnmount(() => measuring.disconnect());

const placeOf = (moment: number) => ((moment - period.from) / (period.to - period.from)) * width.value;
const ticks = computed(() => ticksIn(period, Math.max(2, Math.floor(width.value / 90))));
const nameOf = (type: BriefEntry["type"]) => entryTypes.find((each) => each.type === type)!.name;

/** What an agent does overlaps, such as a question inside a tool. The later one is on top, since it is shorter. */
const rows = computed(() => {
  const known = new Map(agents.map((agent) => [agent.id, { ...agent, bars: [] as { entry: BriefEntry; left: number; width: number; label: string }[] }]));
  for (const entry of entries) {
    const end = entry.end ?? now;
    if (end < period.from || entry.start > period.to) continue;
    if (!known.has(entry.agent)) known.set(entry.agent, { id: entry.agent, name: "An agent that is removed", bars: [] });
    const left = Math.max(-10, placeOf(entry.start));
    const wide = Math.max(5, Math.min(width.value + 10, placeOf(end)) - left - 1);
    known.get(entry.agent)!.bars.push({ entry, left, width: wide, label: wide > 60 ? entry.title : "" });
  }
  return [...known.values()];
});

function turnWheel(event: WheelEvent) {
  const box = lanes.value!.getBoundingClientRect();
  if (event.ctrlKey || event.metaKey) emit("move", zoomed(period, event.deltaY > 0 ? 1.25 : 0.8, (event.clientX - box.left) / box.width));
  else if (event.deltaX !== 0 || event.shiftKey) emit("move", moved(period, (event.deltaX || event.deltaY) / box.width));
  // Otherwise the page is scrolled, as everywhere else.
  else return;
  event.preventDefault();
}

let grabbed: { x: number; period: TimeWindow } | undefined;
function grab(event: PointerEvent) {
  if ((event.target as HTMLElement).closest(".entry")) return;
  grabbed = { x: event.clientX, period };
  lanes.value!.setPointerCapture(event.pointerId);
}
function drag(event: PointerEvent) {
  if (grabbed) emit("move", moved(grabbed.period, (grabbed.x - event.clientX) / width.value));
}
const zoom = (factor: number) => emit("move", follows ? endingAt(zoomed(period, factor, 1), now) : zoomed(period, factor));

/** One that is selected with the keyboard or somewhere else is brought into view, when there are many agents. */
watch(() => selected, () => requestAnimationFrame(() => lanes.value?.querySelector(".entry.selected")?.scrollIntoView({ block: "nearest", inline: "nearest" })));
</script>

<template>
  <div class="timeline">
    <div class="controls">
      <span class="period">{{ momentText(period.from) }}</span>
      <button type="button" aria-label="Earlier" title="Earlier" @click="emit('move', moved(period, -0.5))">‹</button>
      <button type="button" aria-label="Later" title="Later" @click="emit('move', moved(period, 0.5))">›</button>
      <button type="button" aria-label="Show a shorter time" title="Show a shorter time" @click="zoom(0.5)">+</button>
      <button type="button" aria-label="Show a longer time" title="Show a longer time" @click="zoom(2)">−</button>
      <button type="button" :aria-pressed="follows" :class="{ selected: follows }" title="Moves along with the time" @click="emit('follow')">Now</button>
    </div>
    <div class="rows">
      <div class="names">
        <span class="ruler" />
        <button v-for="{ id, name } in rows" :key="id" type="button" class="quiet" :class="{ selected: selectedAgent === id }" :title="name" @click="emit('selectAgent', id)">{{ name }}</button>
      </div>
      <div ref="lanes" class="lanes" @wheel="turnWheel" @pointerdown="grab" @pointermove="drag" @pointerup="grabbed = undefined" @pointercancel="grabbed = undefined">
        <div class="ruler"><span v-for="tick in ticks" :key="tick" :style="{ left: `${placeOf(tick)}px` }">{{ tickText(new Date(tick)) }}</span></div>
        <div v-for="{ id, bars } in rows" :key="id" class="lane" :class="{ selected: selectedAgent === id }">
          <button
            v-for="{ entry, left, width: wide, label } in bars"
            :key="entry.position"
            type="button"
            class="entry"
            :class="[`type-${entry.type}`, { selected: selected === entry.position, open: entry.end === undefined, failed: entry.failed }]"
            :style="{ left: `${left}px`, width: `${wide}px` }"
            :title="`${clockText(entry.start)} ${entry.title}`"
            :aria-label="`${nameOf(entry.type)}: ${entry.title}`"
            @click="emit('select', entry)"
          >{{ label }}</button>
        </div>
        <div v-if="now > period.from && now < period.to" class="now" :style="{ left: `${placeOf(now)}px` }" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.controls { align-items: center; display: flex; flex-wrap: wrap; gap: var(--f1-step); padding: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 3); }
.controls button { min-width: 2.2rem; }
.controls .selected { background: var(--f1-selected); outline: 1px solid var(--f1-accent); }
.period { color: var(--f1-quiet); flex: 1; font-size: var(--f1-text-small); }
.rows { border-top: 1px solid var(--f1-line); display: flex; flex: 1; min-height: 0; overflow: hidden auto; }
.names { display: flex; flex: none; flex-direction: column; max-width: 35%; width: 9rem; }
.names button { border-radius: 0; flex: none; height: 2.4rem; min-height: 0; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
.names .selected, .lane.selected { background: var(--f1-raised); }
.ruler { flex: none; height: 1.5rem; position: relative; }
.ruler span { border-left: 1px solid var(--f1-line); color: var(--f1-quiet); font-size: var(--f1-text-small); padding-left: var(--f1-step); position: absolute; white-space: nowrap; }
.lanes { align-self: flex-start; cursor: grab; flex: 1; min-height: 100%; min-width: 0; overflow: hidden; position: relative; touch-action: pan-y; }
.lane { border-top: 1px solid var(--f1-line); box-sizing: border-box; height: 2.4rem; position: relative; }
.entry { background: var(--type); border: 0; border-radius: 3px; color: var(--f1-on-severity); font-size: var(--f1-text-small); font-weight: 550; height: 1.6rem; min-height: 0; overflow: hidden; padding: 0 var(--f1-step); position: absolute; text-align: left; text-overflow: ellipsis; top: 0.35rem; white-space: nowrap; }
.entry:hover:enabled { background: color-mix(in srgb, var(--type), white 30%); }
.entry.selected { outline: 2px solid var(--f1-text); outline-offset: 1px; z-index: 1; }
.entry.failed { border-bottom: 4px solid var(--f1-bad); }
.entry.open { background: repeating-linear-gradient(45deg, var(--type) 0 8px, color-mix(in srgb, var(--type), white 35%) 8px 16px); }
.type-message { --type: var(--f1-series-4); }
.type-request { --type: var(--f1-series-1); }
.type-tool { --type: var(--f1-series-3); }
.type-question { --type: var(--f1-series-5); }
.now { background: var(--f1-accent); inset-block: 0; pointer-events: none; position: absolute; width: 2px; }
</style>

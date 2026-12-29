<script setup lang="ts">
/** Everything at once: the graph or the board at the top, the debugger below, and the selected agent at the right. */
import { ref } from "vue";
import AgentView from "./AgentView.vue";
import BoardView from "./BoardView.vue";
import EntryInspector from "./EntryInspector.vue";
import GraphView from "./GraphView.vue";
import StoryBar from "./StoryBar.vue";
import TimeLine from "./TimeLine.vue";
import { entries, inThousands, isStopped, open, selectMember, statusOf, task, tokensOf, top } from "./player.ts";
import { members } from "./story.ts";

const topShare = ref(48);
const agentWidth = ref(390);
const area = ref<HTMLElement>();

/** The edges between the parts are moved with the mouse. */
function drag(event: PointerEvent, move: (event: PointerEvent, box: DOMRect) => void) {
  const edge = event.currentTarget as HTMLElement;
  edge.setPointerCapture(event.pointerId);
  const moved = (next: PointerEvent) => move(next, area.value!.getBoundingClientRect());
  edge.addEventListener("pointermove", moved);
  edge.addEventListener("pointerup", () => edge.removeEventListener("pointermove", moved), { once: true });
}
const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));
/** To the one that has waited longest. */
function showWaiting() {
  const first = open.value[0];
  if (!first) return;
  selectMember(first.member);
  task.value = first.task;
}
</script>

<template>
  <header>
    <strong>Agents 1</strong>
    <span class="quiet-text">Software team, on the project <b>word-counter</b></span>
    <span class="space" />
    <button v-if="open.length" type="button" class="waits" @click="showWaiting">{{ open.length === 1 ? "1 question waits" : `${open.length} questions wait` }} for you</button>
    <span class="quiet-text">{{ members.filter(({ id }) => statusOf(id) === "Working").length }} of at most 4 work</span>
    <span class="quiet-text">{{ inThousands(tokensOf(entries)) }} of 500k tokens today</span>
    <button type="button" :class="{ danger: !isStopped }" @click="isStopped = !isStopped">{{ isStopped ? "Let them go on" : "Stop all" }}</button>
  </header>
  <div ref="area" class="area" :style="{ gridTemplateColumns: `minmax(0, 1fr) 6px ${agentWidth}px`, gridTemplateRows: `minmax(0, ${topShare}fr) 6px minmax(0, ${100 - topShare}fr)` }">
    <section class="card top" aria-label="Team">
      <div class="card-heading">
        <div class="switch" role="group" aria-label="What is shown">
          <button v-for="[value, name] in [['graph', 'Graph'], ['board', 'Board']]" :key="value" type="button" class="quiet" :aria-pressed="top === value" @click="top = value!">{{ name }}</button>
        </div>
      </div>
      <GraphView v-if="top === 'graph'" />
      <BoardView v-else />
    </section>
    <div class="edge across" @pointerdown="drag($event, (next, box) => (topShare = between(15, ((next.clientY - box.top) / box.height) * 100, 85)))" />
    <section class="card debugger" aria-label="Debugger">
      <TimeLine />
      <EntryInspector />
    </section>
    <div class="edge down" @pointerdown="drag($event, (next, box) => (agentWidth = between(300, box.right - next.clientX, 700)))" />
    <AgentView class="agent" />
  </div>
  <StoryBar />
</template>

<style>
html, body { height: 100%; }
#app { display: flex; flex-direction: column; height: 100dvh; }
.quiet-text { color: var(--f1-quiet); }
.type-message { --type: var(--f1-series-4); }
.type-request { --type: var(--f1-series-1); }
.type-tool { --type: var(--f1-series-3); }
.type-handover { --type: var(--f1-series-7); }
.type-question { --type: var(--f1-series-5); }
.waits-mark { background: var(--f1-warning); border-radius: 1rem; color: #241a00; font-size: 0.75rem; font-weight: 650; padding: 0.05rem 0.5rem; }
pre { background: var(--f1-surface); border-radius: var(--f1-radius); font: 0.8rem/1.45 ui-monospace, Consolas, monospace; margin: 0.3rem 0; overflow-wrap: anywhere; padding: 0.5rem; white-space: pre-wrap; }
</style>
<style scoped>
header { align-items: center; background: var(--f1-frame); display: flex; flex-wrap: wrap; gap: 0.3rem 1.1rem; padding: 0.4rem 0.8rem; }
header strong { font-size: 1.05rem; }
.space { flex: 1; }
.waits { background: var(--f1-warning); color: #241a00; }
.waits:hover:enabled { background: color-mix(in srgb, var(--f1-warning), white 25%); }
.area { display: grid; flex: 1; min-height: 0; padding: 0.4rem 0.6rem; }
.area > .card { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: hidden; }
.top { grid-area: 1 / 1; }
.across { cursor: row-resize; grid-area: 2 / 1; }
.area > .debugger { display: grid; grid-area: 3 / 1; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
.down { cursor: col-resize; grid-area: 1 / 2 / 4; }
.agent { grid-area: 1 / 3 / 4; }
.edge { border-radius: 3px; touch-action: none; }
.edge:hover { background: var(--f1-accent); }
.top .card-heading { padding-inline: 0.5rem; }
.switch { display: flex; gap: 0.2rem; }
.switch [aria-pressed="true"] { background: var(--f1-selected); font-weight: 650; }
</style>

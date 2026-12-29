<script setup lang="ts">
/** The debugger with a row for each type of entry, what is selected in it, and the agent at the right. */
import { computed, nextTick, ref, watch } from "vue";
import AgentView from "./AgentView.vue";
import { chosen, clock, entries, facts, isConnected, now, open, problems, secondsOf, selected, typeNames } from "./connection.ts";
import type { EntryType } from "./types.ts";

const zoom = ref(12);
const scroller = ref<HTMLElement>();
const types = Object.keys(typeNames) as EntryType[];
const from = computed(() => entries.value[0]?.start ?? now.value);
const until = computed(() => Math.max(from.value, ...entries.value.map(({ start, end }) => end ?? Math.max(start, now.value))));
const left = (moment: number) => ((moment - from.value) / 1000) * zoom.value;
const step = computed(() => [1, 2, 5, 10, 30, 60, 300, 900].find((seconds) => seconds * zoom.value > 70) ?? 3600);
const ticks = computed(() => Array.from({ length: Math.min(500, Math.floor((until.value - from.value) / 1000 / step.value) + 1) }, (_, index) => from.value + index * step.value * 1000));
const place = computed(() => entries.value.findIndex(({ id }) => id === selected.value?.id));
const tokens = computed(() => entries.value.reduce((sum, { request }) => sum + (request?.tokensOut ?? 0), 0));
watch(() => [entries.value.length, zoom.value], async () => {
  if (chosen.value) return;
  await nextTick();
  if (scroller.value) scroller.value.scrollLeft = scroller.value.scrollWidth;
}, { immediate: true });
</script>

<template>
  <header>
    <strong>Agents 1</strong><span class="quiet-text">One real agent, in <b>{{ facts?.folder }}</b></span><span class="space" />
    <span v-if="open.length" class="waits-mark">1 question waits for you</span>
    <span class="quiet-text">{{ tokens }} tokens written</span>
    <span v-if="!isConnected" class="bad">Not connected to the harness</span>
  </header>
  <p v-for="problem in [facts?.problem, ...problems].filter(Boolean)" :key="problem" class="bad problem">{{ problem }}</p>
  <div class="area">
    <section class="card debugger" aria-label="Debugger">
      <div class="card-heading"><span class="space">Debugger</span><input v-model.number="zoom" type="range" min="1" max="60" aria-label="Zoom" title="Zoom" /></div>
      <div class="rows">
        <div class="names"><span class="ruler" /><span v-for="type in types" :key="type">{{ typeNames[type] }}</span></div>
        <div ref="scroller" class="scroller"><div class="lanes" :style="{ width: `${left(until) + 40}px` }">
          <div class="ruler"><span v-for="tick in ticks" :key="tick" :style="{ left: `${left(tick)}px` }">{{ clock(tick) }}</span></div>
          <div v-for="type in types" :key="type" class="lane">
            <button v-for="entry in entries.filter((one) => one.type === type)" :key="entry.id" type="button" class="entry" :class="[`type-${type}`, { selected: selected?.id === entry.id, failed: entry.tool?.failed }]" :style="{ left: `${left(entry.start)}px`, width: `${Math.max(7, secondsOf(entry) * zoom - 1)}px` }" :title="`${clock(entry.start)} ${entry.title}`" :aria-label="`${typeNames[type]}: ${entry.title}`" @click="chosen = entry.id">{{ secondsOf(entry) * zoom > 60 ? entry.title : "" }}</button>
          </div>
        </div></div>
      </div>
    </section>
    <section class="card inspector" aria-label="Inspector">
      <div class="card-heading">
        <span class="space">{{ selected ? typeNames[selected.type] : "Nothing yet" }}</span>
        <button v-if="chosen" type="button" class="quiet" @click="chosen = undefined">Latest</button>
        <button type="button" class="quiet" :disabled="place < 1" aria-label="The one before" @click="chosen = entries[place - 1]!.id">‹</button>
        <button type="button" class="quiet" :disabled="place < 0 || place >= entries.length - 1" aria-label="The next" @click="chosen = entries[place + 1]!.id">›</button>
      </div>
      <div v-if="selected" class="details">
        <p class="quiet-text">{{ clock(selected.start) }}, {{ selected.end ? "took" : "still going on, for" }} {{ secondsOf(selected).toFixed(1) }} s</p>
        <template v-if="selected.request">
          <table><tbody>
            <tr><th>Model</th><td>{{ selected.request.model }}</td></tr>
            <tr><th>Tokens in</th><td>{{ selected.request.tokensIn ?? "Not known" }}</td></tr>
            <tr><th>Tokens out</th><td>{{ selected.request.tokensOut ?? "Not known" }}</td></tr>
            <tr><th>Messages sent</th><td>{{ selected.request.messages }}</td></tr>
          </tbody></table>
          <p v-if="selected.request.error" class="bad">{{ selected.request.error }}</p>
          <template v-if="selected.request.thoughts"><h2>Thoughts</h2><pre>{{ selected.request.thoughts }}</pre></template>
          <template v-if="selected.request.says"><h2>Answer</h2><pre>{{ selected.request.says }}</pre></template>
          <h2>Instructions</h2><pre>{{ selected.request.instructions }}</pre>
        </template>
        <template v-else-if="selected.tool">
          <h2>{{ selected.tool.name }}</h2>
          <template v-for="(value, name) in selected.tool.arguments" :key="name"><span class="quiet-text">{{ name }}</span><pre>{{ value }}</pre></template>
          <h2>Result</h2><pre>{{ selected.tool.result ?? "Still running" }}</pre>
          <p v-if="selected.tool.allowedBy" class="quiet-text">Why it was allowed: {{ selected.tool.allowedBy }}</p>
        </template>
        <template v-else-if="selected.question"><p>{{ selected.question.text }}</p><pre>{{ selected.question.detail }}</pre><p>{{ selected.question.answer ? `Answer: ${selected.question.answer}` : selected.end ? "It was interrupted" : "Nobody has answered yet" }}</p></template>
        <pre v-else>{{ selected.text }}</pre>
        <details><summary>As it is in the log</summary><pre>{{ JSON.stringify(selected, null, 2) }}</pre></details>
      </div>
    </section>
    <AgentView class="agent" />
  </div>
</template>

<style>
html, body { height: 100%; }
#app { display: flex; flex-direction: column; height: 100dvh; }
.quiet-text { color: var(--f1-quiet); }
.bad { color: var(--f1-bad); }
.space { flex: 1; }
.waits-mark { background: var(--f1-warning); border-radius: 1rem; color: #241a00; font-size: 0.8rem; font-weight: 650; padding: 0.1rem 0.7rem; }
pre { background: var(--f1-surface); border-radius: var(--f1-radius); font: 0.8rem/1.45 ui-monospace, Consolas, monospace; margin: 0.3rem 0; overflow-wrap: anywhere; padding: 0.5rem; white-space: pre-wrap; }
</style>
<style scoped>
header { align-items: center; background: var(--f1-frame); display: flex; flex-wrap: wrap; gap: 0.3rem 1.1rem; padding: 0.4rem 0.8rem; }
.problem { margin: 0.4rem 0.8rem; }
.area { display: grid; flex: 1; gap: 0.5rem; grid-template-columns: minmax(0, 1fr) minmax(22rem, 32rem); grid-template-rows: auto minmax(0, 1fr); min-height: 0; padding: 0.5rem; }
.area > .card { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: hidden; }
.agent { grid-area: 1 / 2 / 3; }
.type-message { --type: var(--f1-series-4); }
.type-request { --type: var(--f1-series-1); }
.type-tool { --type: var(--f1-series-3); }
.type-question { --type: var(--f1-series-5); }
.rows { display: flex; min-height: 0; }
.names { display: flex; flex: none; flex-direction: column; font-size: 0.8rem; padding-inline: 0.7rem; }
.names span:not(.ruler) { height: 2.2rem; line-height: 2.2rem; }
.ruler { flex: none; height: 1.4rem; position: relative; }
.ruler span { border-left: 1px solid var(--f1-line); color: var(--f1-quiet); font-size: 0.7rem; padding-left: 0.2rem; position: absolute; }
.scroller { flex: 1; min-width: 0; overflow-x: auto; }
.lanes { min-width: 100%; }
.lane { border-top: 1px solid var(--f1-line); box-sizing: border-box; height: 2.2rem; position: relative; }
.entry { background: var(--type); border: 0; border-radius: 3px; color: #0b0d12; font-size: 0.72rem; font-weight: 550; height: 1.5rem; min-height: 0; overflow: hidden; padding: 0 0.3rem; position: absolute; text-align: left; top: 0.3rem; white-space: nowrap; }
.entry:hover:enabled { background: color-mix(in srgb, var(--type), white 30%); }
.entry.failed { border-bottom: 4px solid var(--f1-bad); }
.entry.selected { outline: 2px solid var(--f1-text); outline-offset: 1px; z-index: 1; }
.details { overflow: auto; overflow-wrap: anywhere; padding: 0.6rem 0.9rem; }
.details p { margin: 0 0 0.5rem; }
summary { cursor: pointer; padding: 0.4rem 0; }
th { white-space: nowrap; width: 1%; }
</style>

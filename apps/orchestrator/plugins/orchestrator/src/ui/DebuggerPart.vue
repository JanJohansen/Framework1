<script setup lang="ts">
/** The time line of all agents, and the inspector for the entry that is selected. */
import { computed, onScopeDispose, ref, watch } from "vue";
import { useF1, useViewPath } from "@f1/sdk/vue";
import type { BriefEntry, EntriesFound, EntryFound, LoggedEntry } from "../types/own-types.ts";
import { agentPath, debuggerPath, debuggerPlaceIn, entryTypes, type ShownType } from "./address.ts";
import EntryInspector from "./EntryInspector.vue";
import TimeLine from "./TimeLine.vue";
import { endingAt, showing, type TimeWindow } from "./time-window.ts";
import { keyOf, useAgents } from "./use-agents.ts";
import { usePeriod } from "./use-period.ts";

/** `selected` is what the address has after the part. */
const { selected } = defineProps<{ selected?: string }>();
const f1 = useF1();
const changePath = useViewPath();
const { agents } = useAgents();
const place = computed(() => debuggerPlaceIn(selected));

const now = ref(Date.now());
/** The last five minutes. */
const period = ref<TimeWindow>(endingAt({ from: 0, to: 5 * 60_000 }, now.value));
const follows = ref(true);
const { entries, hasMore, problem } = usePeriod(() => period.value, () => place.value.types);
const timer = setInterval(() => {
  now.value = Date.now();
  if (follows.value) period.value = endingAt(period.value, now.value);
}, 1000);
onScopeDispose(() => clearInterval(timer));

const latest = ref<number>();
f1.subscribe("orchestrator/log:outputs.entry").onEvent(({ data }) => (latest.value = Math.max(latest.value ?? 0, (data as LoggedEntry).position)));
const position = computed(() => place.value.entry ?? latest.value);
const selectedAgent = ref<string>();

/** When it is opened, it shows the entry in the address, or the end of the log if nothing has happened for a while. */
async function begin() {
  const wanted = place.value.entry;
  const entry = wanted !== undefined
    ? ((await f1.call("orchestrator/log:calls.get", { position: wanted })) as EntryFound).entry
    : ((await f1.call("orchestrator/log:calls.read", { limit: 1 })) as EntriesFound).entries[0];
  if (!entry) return;
  latest.value ??= entry.position;
  selectedAgent.value = entry.agent;
  const end = entry.end ?? Date.now();
  if (entry.start >= period.value.from) return;
  follows.value = false;
  period.value = wanted !== undefined ? showing(period.value, entry.start) : endingAt(period.value, end);
}
const isThere = f1.subscribe("orchestrator/log:online");
let hasBegun = false;
watch(() => isThere.data === true && f1.connection === "connected", (canRead) => {
  if (!canRead || hasBegun) return;
  hasBegun = true;
  // What is wrong is told by the time line or the inspector.
  begin().catch(() => {});
}, { immediate: true });

function select(entry: number) {
  changePath(debuggerPath({ entry, types: place.value.types }));
}
function selectEntry(entry: BriefEntry) {
  selectedAgent.value = entry.agent;
  select(entry.position);
}
/** One that was chosen in the inspector may be outside of what is seen. */
watch(entries, () => bringIntoView());
watch(() => place.value.entry, async (wanted) => {
  if (wanted === undefined || bringIntoView()) return;
  const found = (await f1.call("orchestrator/log:calls.get", { position: wanted }).catch(() => undefined)) as EntryFound | undefined;
  if (found && place.value.entry === wanted) move(showing(period.value, found.entry.start));
});
let shown: number | undefined;
function bringIntoView(): boolean {
  const wanted = place.value.entry;
  const entry = entries.value.find((each) => each.position === wanted);
  if (!entry) return false;
  if (shown === wanted) return true;
  shown = wanted;
  if (entry.start > period.value.to || (entry.end ?? now.value) < period.value.from) move(showing(period.value, entry.start));
  return true;
}
function move(next: TimeWindow) {
  period.value = next;
  follows.value = now.value >= next.from && next.to > now.value && follows.value && next.to - now.value < (next.to - next.from) * 0.1;
}
function follow() {
  follows.value = true;
  now.value = Date.now();
  period.value = endingAt(period.value, now.value);
}
function toggle(type: ShownType) {
  const types = entryTypes.map((each) => each.type).filter((each) => (each === type) !== place.value.types.includes(each));
  changePath(debuggerPath({ entry: place.value.entry, types }));
}
const nameOf = (id: string) => agents.value.find((agent) => agent.id === id)?.name;
const showAgent = (entry: LoggedEntry) => changePath(agentPath(keyOf(entry.agent), entry.position));
</script>

<template>
  <div class="card debugger">
    <div class="left">
      <h2 class="card-heading">
        <span>Debugger</span>
        <span class="filters" role="group" aria-label="What is shown">
          <button v-for="{ type, name } in entryTypes" :key="type" type="button" class="quiet" :class="`type-${type}`" :aria-pressed="place.types.includes(type)" @click="toggle(type)"><i />{{ name }}</button>
        </span>
      </h2>
      <p v-if="problem" class="problem">{{ problem }}</p>
      <p v-else-if="hasMore" class="note">There is too much in this time to show all of it. Only the latest is shown. Show a shorter time to see the rest.</p>
      <TimeLine :agents="agents" :entries="entries" :selected="position" :selected-agent="selectedAgent" :period="period" :follows="follows" :now="now" @move="move" @follow="follow" @select="selectEntry" @select-agent="(id) => (selectedAgent = id)" />
    </div>
    <EntryInspector v-if="position !== undefined" class="right" :position="position" :agent-name="nameOf" @select="select" @show-agent="showAgent" />
    <p v-else class="right note">Nothing has happened yet.</p>
  </div>
</template>

<style scoped>
.debugger { display: grid; flex: 1; grid-template-columns: minmax(0, 1fr) minmax(16rem, 26rem); min-height: 0; overflow: hidden; }
.left { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.left > :last-child { flex: 1; }
.right { border-left: 1px solid var(--f1-line); }
.card-heading { border-radius: 0; flex-wrap: wrap; }
.filters { display: flex; flex-wrap: wrap; font-size: 0.8rem; font-weight: 400; }
.filters button { align-items: center; display: flex; gap: 0.35rem; }
.filters button[aria-pressed="false"] { color: var(--f1-quiet); text-decoration: line-through; }
.filters i { background: var(--type); border-radius: 2px; height: 0.7rem; width: 0.7rem; }
.filters button[aria-pressed="false"] i { background: none; box-shadow: inset 0 0 0 1px var(--type); }
.type-message { --type: var(--f1-series-4); }
.type-request { --type: var(--f1-series-1); }
.type-tool { --type: var(--f1-series-3); }
.type-question { --type: var(--f1-series-5); }
.note { color: var(--f1-quiet); }
.note, .problem { margin: 0.6rem 0.9rem; }
.note.right { margin: 0; padding: 1rem; }
.problem { color: var(--f1-bad); }
@media (max-width: 900px) {
  .debugger { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(12rem, 1fr) minmax(12rem, 1.2fr); }
  .right { border-left: 0; border-top: 1px solid var(--f1-line); }
}
</style>

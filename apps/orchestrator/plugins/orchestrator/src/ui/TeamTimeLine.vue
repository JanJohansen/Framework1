<script setup lang="ts">
/** The time line of the agents of one team, below its board or its graph. It shows the end of the log if nothing has happened for a while. */
import { computed, watch } from "vue";
import { useF1 } from "@f1/sdk/vue";
import type { EntriesFound } from "../types/own-types.ts";
import { entryTypes } from "./address.ts";
import TimeLine from "./TimeLine.vue";
import type { ShownAgent } from "./use-agents.ts";
import { useMovingPeriod } from "./use-moving-period.ts";
import { usePeriod } from "./use-period.ts";

const { agents, selected } = defineProps<{ agents: readonly ShownAgent[]; /** The position of an entry. */ selected?: number; /** The ID of an agent. */ selectedAgent?: string }>();
const emit = defineEmits<{ select: [agent: string, entry?: number] }>();
const f1 = useF1();
const { now, period, follows, move, follow, show, showEnd } = useMovingPeriod();
const types = entryTypes.map(({ type }) => type);
const all = usePeriod(() => period.value, () => types);
const { problem } = all;
const entries = computed(() => all.entries.value.filter(({ agent }) => agents.some(({ id }) => id === agent)));

const isThere = f1.subscribe("orchestrator/log:online");
let hasBegun = false;
watch(() => isThere.data === true && f1.connection === "connected", async (canRead) => {
  if (!canRead || hasBegun) return;
  hasBegun = true;
  // What is wrong is told by the time line itself.
  const last = await Promise.all(agents.map(({ id }) => f1.call("orchestrator/log:calls.read", { agent: id, limit: 1 }) as Promise<EntriesFound>)).catch(() => []);
  const ends = last.flatMap(({ entries }) => entries.map(({ start, end }) => end ?? Math.max(start, now.value)));
  if (ends.length > 0 && Math.max(...ends) < period.value.from) showEnd(Math.max(...ends));
}, { immediate: true });
watch(() => selected, (position) => {
  const entry = entries.value.find((each) => each.position === position);
  if (entry && (entry.start > period.value.to || (entry.end ?? now.value) < period.value.from)) show(entry.start);
});
</script>

<template>
  <section class="card" aria-label="Time line">
    <p v-if="problem">{{ problem }}</p>
    <TimeLine :agents="agents" :entries="entries" :selected="selected" :selected-agent="selectedAgent" :period="period" :follows="follows" :now="now" @move="move" @follow="follow" @select="(entry) => emit('select', entry.agent, entry.position)" @select-agent="(id) => emit('select', id)" />
  </section>
</template>

<style scoped>
section { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
p { color: var(--f1-bad); margin: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3.5); }
</style>

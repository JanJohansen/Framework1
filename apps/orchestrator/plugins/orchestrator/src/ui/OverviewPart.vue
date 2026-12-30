<script setup lang="ts">
/** How much there is to do in all teams, what waits for a person, and what has happened last. Each number leads to what it counts. */
import { computed, ref } from "vue";
import { momentText } from "@f1/sdk";
import { useF1, useViewPath } from "@f1/sdk/vue";
import { agentPath, debuggerPath, entryTypes, teamPath } from "./address.ts";
import QuestionList from "./QuestionList.vue";
import { keyOf, useAgents } from "./use-agents.ts";
import { useEntries } from "./use-entries.ts";
import { inShort, isOpen, useTeams } from "./use-teams.ts";

const shownEntries = 8;
const f1 = useF1();
const changePath = useViewPath();
const { agents, questions } = useAgents();
const { teams, tasks, requests } = useTeams();
const working = computed(() => agents.value.filter(({ status }) => status === "working").length);
const active = computed(() => teams.value.flatMap((team) => tasks.value.filter((task) => task.team === team.id && isOpen(task, team))));
/** To the team that has them, or to all when there are several. */
function showActive() {
  const its = new Set(active.value.map(({ team }) => team));
  changePath(its.size === 1 ? teamPath(keyOf([...its][0]!)) : "teams");
}
const waits = ref<HTMLElement>();
const usage = f1.subscribe("orchestrator/usage:outputs.tokens.value");
const { entries } = useEntries(() => ({ limit: shownEntries }));
const latest = computed(() => entries.value.slice(-shownEntries).reverse());
const agentOf = (id: string) => agents.value.find((agent) => agent.id === id);
const showEntry = (entry?: number) => changePath(debuggerPath({ ...(entry !== undefined && { entry }), types: entryTypes.map(({ type }) => type) }));
</script>

<template>
  <div class="overview">
    <section class="numbers" aria-label="Numbers">
      <button type="button" class="card number" @click="changePath('agents')"><b>{{ agents.length }}</b><span>{{ agents.length === 1 ? "agent" : "agents" }}, {{ working }} working</span></button>
      <button type="button" class="card number" @click="showActive"><b>{{ active.length }}</b><span>active {{ active.length === 1 ? "task" : "tasks" }} in {{ teams.length }} {{ teams.length === 1 ? "team" : "teams" }}</span></button>
      <button type="button" class="card number" :class="{ waiting: questions.length }" @click="waits!.scrollIntoView({ block: 'nearest' })"><b>{{ questions.length }}</b><span>{{ questions.length === 1 ? "waits" : "wait" }} for you</span></button>
      <button type="button" class="card number" @click="showEntry()"><b>{{ inShort((usage.data as number | undefined) ?? 0) }}</b><span>tokens today</span></button>
    </section>
    <div class="lists">
      <section ref="waits" class="card" aria-label="Waits for you">
        <h2 class="card-heading">Waits for you</h2>
        <QuestionList :questions="questions" :jobs="[...tasks, ...requests]" />
      </section>
      <section class="card" aria-label="Latest activity">
        <h2 class="card-heading">Latest activity</h2>
        <p v-if="!latest.length">Nothing has happened yet.</p>
        <div v-for="entry in latest" :key="entry.position" class="entry">
          <button v-if="agentOf(entry.agent)" type="button" class="link" @click="changePath(agentPath(keyOf(entry.agent)))">{{ agentOf(entry.agent)!.name }}</button><span v-else>An agent that is removed</span>
          <small>{{ momentText(entry.start) }}</small>
          <button type="button" class="link title" @click="showEntry(entry.position)">{{ entry.title }}</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.overview { display: grid; gap: 0.8rem; max-width: 80rem; }
.numbers { display: grid; gap: 0.8rem; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); }
.number { border: 0; display: grid; font-weight: 400; padding: 0.8rem 1rem; text-align: left; }
.number:hover:enabled { background: var(--f1-raised); }
.number b { font-size: 1.6rem; line-height: 1.2; }
.number span, small, p { color: var(--f1-quiet); }
.number.waiting b { color: var(--f1-warning); }
.lists { align-items: start; display: grid; gap: 0.8rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); }
p { margin: 1rem; }
.entry { border-bottom: 1px solid var(--f1-line); display: grid; gap: 0 1rem; grid-template-columns: minmax(0, 1fr) auto; padding: 0.5rem 1rem; }
.link { background: none; border: 0; font: inherit; font-weight: 550; min-height: 0; padding: 0; text-align: left; }
.link:hover:enabled { background: none; text-decoration: underline; }
.title { color: var(--f1-quiet); font-weight: 400; grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>

<script setup lang="ts">
/** How much there is to do in all teams, what waits for a person, and what has happened last. Each number leads to what it counts. */
import { computed, ref } from "vue";
import { momentText } from "@f1/sdk";
import { useF1, useViewPath } from "@f1/sdk/vue";
import { agentPath, debuggerPath, entryTypes, teamPath } from "./address.ts";
import QuestionList from "./QuestionList.vue";
import { useAction } from "./use-action.ts";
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
const stopped = computed(() => teams.value.filter(({ paused }) => paused));
const isAnythingToStop = computed(() => stopped.value.length < teams.value.length || agents.value.some(({ team, status }) => team === undefined && (status === "working" || status === "waiting")));
const { isBusy, problem, run } = useAction();
const stopAll = () => run(() => f1.call("orchestrator/teams:calls.stopAll"));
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
      <div class="card agents">
        <button type="button" class="number" @click="changePath('agents')"><b>{{ agents.length }}</b><span>{{ agents.length === 1 ? "agent" : "agents" }}, {{ working }} working</span></button>
        <div v-if="agents.length" class="stop">
          <button type="button" class="danger" title="Every team stops until you let it go on, and agents without a team are interrupted" :disabled="isBusy || !isAnythingToStop" @click="stopAll">Stop all teams</button>
        </div>
        <p v-if="stopped.length" role="status">{{ stopped.length === 1 ? `${stopped[0]!.name} is` : `${stopped.length} teams are` }} stopped. <button type="button" class="link" @click="changePath(stopped.length === 1 ? teamPath(stopped[0]!.key) : 'teams')">{{ stopped.length === 1 ? "Open it to let it go on" : "Open one to let it go on" }}</button></p>
        <p v-if="problem" role="alert">{{ problem }}</p>
      </div>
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
.overview { display: grid; gap: calc(var(--f1-step) * 3); max-width: 80rem; }
.numbers { display: grid; gap: calc(var(--f1-step) * 3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); }
.number { align-content: start; border: 0; display: grid; font-weight: 400; padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4); text-align: left; }
/* The link fills what the button does not need, and the line between them shows where it ends. */
.agents { display: flex; flex-wrap: wrap; overflow: hidden; padding: 0; }
.agents .number { background: none; border-radius: 0; flex: 1; white-space: nowrap; }
.stop { align-items: center; border-left: 1px solid var(--f1-line); display: flex; padding: calc(var(--f1-step) * 3); }
.agents p { border-top: 1px solid var(--f1-line); flex-basis: 100%; margin: 0; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4); }
.agents p .link { color: var(--f1-accent); text-decoration: underline; }
.agents [role="alert"] { color: var(--f1-bad); }
.number:hover:enabled { background: var(--f1-raised); }
.number b { font-size: var(--f1-text-title); line-height: 1.2; }
.number span, small, p { color: var(--f1-quiet); }
.number.waiting b { color: var(--f1-warning); }
.lists { align-items: start; display: grid; gap: calc(var(--f1-step) * 3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); }
p { margin: calc(var(--f1-step) * 4); }
.entry { border-bottom: 1px solid var(--f1-line); display: grid; gap: 0 calc(var(--f1-step) * 4); grid-template-columns: minmax(0, 1fr) auto; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4); }
.link { background: none; border: 0; font: inherit; font-weight: 550; min-height: 0; padding: 0; text-align: left; }
.link:hover:enabled { background: none; text-decoration: underline; }
.title { color: var(--f1-quiet); font-weight: 400; grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>

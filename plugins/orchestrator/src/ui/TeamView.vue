<script setup lang="ts">
/** A team: its board or its graph, what its agents have done and when, and at the right what is selected. What is selected in one of them is marked in the others. */
import { computed, ref } from "vue";
import { tellEditing, useF1, useViewPath } from "@f1/sdk/vue";
import { person } from "../types/own-types.ts";
import { debuggerPath, entryTypes, teamPath, type TeamPlace } from "./address.ts";
import AgentView from "./AgentView.vue";
import BoardView from "./BoardView.vue";
import GraphView from "./GraphView.vue";
import JobView from "./JobView.vue";
import QuestionList from "./QuestionList.vue";
import TeamTimeLine from "./TeamTimeLine.vue";
import { useAction } from "./use-action.ts";
import { keyOf, useAgents } from "./use-agents.ts";
import { useProjects } from "./use-projects.ts";
import { isOpen, useTeams, waitingIn, type ShownTeam } from "./use-teams.ts";

/** `place` is what the address has. */
const { team, place } = defineProps<{ team: ShownTeam; place: TeamPlace }>();
const f1 = useF1();
const changePath = useViewPath();
const now = useTeams();
const { agents, questions } = useAgents();
const projects = useProjects();
const project = computed(() => projects.value.find(({ id }) => id === team.project));
const tasks = computed(() => now.tasks.value.filter((task) => task.team === team.id));
const requests = computed(() => now.requests.value.filter((request) => request.team === team.id));
const job = computed(() => tasks.value.find(({ key }) => key === place.selected) ?? requests.value.find(({ key }) => key === place.selected));
const members = computed(() => agents.value.filter(({ id }) => team.members.some((member) => member.id === id)));
const agent = computed(() => members.value.find(({ key }) => key === place.selected));
const isPerson = computed(() => place.selected === person);
/** Whether something is left to do. */
const hasOpen = computed(() => tasks.value.some((task) => isOpen(task, team)) || requests.value.some(({ state }) => state !== "finished"));
const waiting = computed(() => waitingIn(team, [...tasks.value, ...requests.value], questions.value));
const waitingAgents = computed(() => new Set([
  ...members.value.filter(({ id, status }) => status === "waiting" || questions.value.some(({ member }) => member === id)).map(({ id }) => id),
  ...[...tasks.value, ...requests.value].flatMap(({ hold, member }) => (hold !== undefined && member !== undefined ? [member] : [])),
]));
/** The agent that has the selected task, and the task that the selected agent has. */
const nearAgent = computed(() => agent.value ?? members.value.find(({ id }) => id === job.value?.member));
const nearJob = computed(() => job.value ?? [...tasks.value, ...requests.value].find(({ member }) => member !== undefined && member === agent.value?.id));

const select = (selected?: string, entry?: number) => changePath(teamPath(team.key, { selected, entry, view: place.view }));
const show = (view: TeamPlace["view"]) => changePath(teamPath(team.key, { ...place, view }));
const showInDebugger = (entry: number) => changePath(debuggerPath({ entry, types: entryTypes.map(({ type }) => type) }));

const { isBusy, problem, run } = useAction();
const call = (name: string, given: Record<string, unknown> = {}) => f1.call(`${team.id}:calls.${name}`, given);
const wanted = ref("");
const ask = () => run(async () => {
  const id = (await call("request", { text: wanted.value })) as string;
  wanted.value = "";
  select(keyOf(id));
});
const isAdding = ref(false);
const task = ref({ title: "", description: "", ready: true });
const add = () => run(async () => {
  const id = (await call("addTask", { ...task.value })) as string;
  task.value = { title: "", description: "", ready: true };
  isAdding.value = false;
  select(keyOf(id));
});
tellEditing(() => wanted.value.trim() !== "" || (isAdding.value && (task.value.title !== "" || task.value.description !== "")));
const isRemoving = ref(false);
const remove = () => run(async () => {
  await call("remove");
  changePath("teams");
});
</script>

<template>
  <div class="team" :class="{ 'has-selected': job || agent || isPerson }">
    <section class="card work" :aria-label="team.name">
      <h2 class="card-heading">
        <button type="button" class="quiet" aria-label="All teams" @click="changePath('teams')">‹</button>
        <span class="name">{{ team.name }}</span><small>{{ project?.name }}<button type="button" class="quiet definition" title="Who is in it, and the columns of its board" @click="changePath(`configuration/${keyOf(team.definition)}`)">Definition</button></small>
        <span class="switch" role="group" aria-label="What is shown">
          <button type="button" class="quiet" :aria-pressed="place.view === 'board'" @click="show('board')">Board</button>
          <button type="button" class="quiet" :aria-pressed="place.view === 'graph'" @click="show('graph')">Graph</button>
        </span>
        <button v-if="team.paused" type="button" class="primary" :disabled="isBusy" @click="run(() => call('goOn'))">Resume</button>
        <button v-else type="button" class="danger" title="Every agent is interrupted, and nobody begins with anything" :disabled="isBusy" @click="run(() => call('stop'))">Stop all</button>
        <button type="button" class="quiet" :aria-pressed="isRemoving" title="Its agents end, and what has been done stays in the log" @click="isRemoving = !isRemoving">Remove</button>
      </h2>
      <p v-if="team.paused" class="notice">The team is stopped. No agent works until you resume it.</p>
      <p v-if="team.isBehind" class="notice">Its definition has been changed. <button type="button" :disabled="isBusy || hasOpen" :title="hasOpen ? 'When nothing is left to do' : 'New agents are made, and those that are not in it any more end'" @click="run(() => call('update'))">Update the team</button> <small v-if="hasOpen">Possible when it has nothing left to do.</small></p>
      <p v-if="isRemoving" class="notice">Its agents end. What they have done stays in the log. <button type="button" class="danger" @click="remove">Remove {{ team.name }}</button> <button type="button" class="quiet" @click="isRemoving = false">Cancel</button></p>
      <form v-if="!isAdding" class="ask" @submit.prevent="ask">
        <textarea v-model="wanted" rows="2" required aria-label="Describe what you want" placeholder="Describe what you want" @keydown.enter.exact.prevent="wanted.trim() && ask()" />
        <button class="primary" :disabled="isBusy || !wanted.trim()">Send request</button>
        <button type="button" @click="isAdding = true">Add a task</button>
      </form>
      <form v-else class="add" @submit.prevent="add">
        <label>Title<input v-model="task.title" required maxlength="200" /></label>
        <label>Description<textarea v-model="task.description" rows="4" placeholder="What is to change, and what it must fulfil" /></label>
        <label class="check"><input v-model="task.ready" type="checkbox" />The description is complete, and work can begin</label>
        <div><button class="primary" :disabled="isBusy">Add the task</button> <button type="button" class="quiet" @click="isAdding = false">Cancel</button></div>
      </form>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <BoardView v-if="place.view === 'board'" :columns="team.plan.columns" :tasks="tasks" :requests="requests" :agents="agents" :questions="questions" :selected="nearJob?.key" @select="select" />
      <GraphView v-else :plan="team.plan" :members="team.members" :agents="members" :tasks="tasks" :requests="requests" :waiting="waiting.length" :waiting-agents="waitingAgents" :selected="isPerson ? person : nearAgent?.key" @select="select" />
    </section>
    <TeamTimeLine v-if="members.length" class="time" :agents="members" :selected="place.entry" :selected-agent="nearAgent?.id" @select="(id, entry) => select(keyOf(id), entry)" />
    <JobView v-if="job" :key="job.id" :job="job" :team="team" :tasks="tasks" :agents="agents" :questions="questions" class="right" @close="select()" @select="select" />
    <AgentView v-else-if="agent" :key="agent.key" class="right" :agent="agent" :questions="questions.filter(({ member }) => member === agent!.id)" :selected="place.entry" @show-in-debugger="showInDebugger">
      <template #after><button type="button" class="quiet" aria-label="Close" @click="select()">✕</button></template>
    </AgentView>
    <section v-else-if="isPerson" class="card right" aria-label="Waits for you">
      <h2 class="card-heading"><span class="title">Waits for you</span><button type="button" class="quiet" aria-label="Close" @click="select()">✕</button></h2>
      <QuestionList :questions="waiting" :jobs="[...tasks, ...requests]" />
    </section>
  </div>
</template>

<style scoped>
.team { display: grid; flex: 1; gap: calc(var(--f1-step) * 3); grid-template: minmax(0, 1fr) auto / minmax(0, 1fr); min-height: 0; }
.time { max-height: 17rem; }
.right { grid-area: 1 / 2 / 3; min-height: 0; overflow: auto; }
.switch { display: flex; gap: var(--f1-step); }
.switch [aria-pressed="true"] { background: var(--f1-selected); font-weight: 650; }
.team.has-selected { grid-template-columns: minmax(0, 1fr) minmax(18rem, 26rem); }
.work { display: flex; flex-direction: column; min-height: 0; overflow: auto; }
.title { flex: 1; }
.work h2 { flex-wrap: wrap; }
.name { overflow: hidden; text-overflow: ellipsis; }
h2 small { color: var(--f1-quiet); flex: 1; font-weight: 400; }
.definition { margin-left: calc(var(--f1-step) * 2.5); }
.notice { background: var(--f1-raised); margin: 0; padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 4); }
/* It lies on the colour that a button has elsewhere. */
.notice button:not(.primary, .danger, .quiet) { background: var(--f1-surface); }
.notice button:not(.primary, .danger, .quiet):hover:enabled { background: color-mix(in srgb, var(--f1-surface), var(--f1-text) 10%); }
[role="alert"] { color: var(--f1-bad); margin: 0 calc(var(--f1-step) * 4); }
.ask { align-items: end; display: flex; flex-wrap: wrap; gap: calc(var(--f1-step) * 1.5); padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 3); }
.ask textarea { flex: 1 1 16rem; resize: vertical; }
.add { display: grid; gap: calc(var(--f1-step) * 2.5); max-width: 44rem; padding: calc(var(--f1-step) * 3); }
label { display: grid; gap: var(--f1-step); }
label.check { align-items: center; display: flex; gap: calc(var(--f1-step) * 2); }
textarea { width: 100%; }
@media (max-width: 900px) {
  .team, .team.has-selected { grid-template-columns: minmax(0, 1fr); }
  .time, .has-selected .work { display: none; }
  .right { grid-area: 1 / 1 / 3; }
}
</style>

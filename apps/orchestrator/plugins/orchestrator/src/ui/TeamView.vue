<script setup lang="ts">
/** A team with its board, and the task or user request that is selected. */
import { computed, ref } from "vue";
import { useF1, useViewPath } from "@f1/sdk/vue";
import { teamPath } from "./address.ts";
import BoardView from "./BoardView.vue";
import JobView from "./JobView.vue";
import { useAction } from "./use-action.ts";
import { keyOf, useAgents } from "./use-agents.ts";
import { useProjects } from "./use-projects.ts";
import { useTeams, type ShownTeam } from "./use-teams.ts";

/** `selected` is the key of a task or a user request, such as `task-3`. */
const { team, selected } = defineProps<{ team: ShownTeam; selected?: string }>();
const f1 = useF1();
const changePath = useViewPath();
const now = useTeams();
const { agents, questions } = useAgents();
const projects = useProjects();
const project = computed(() => projects.value.find(({ id }) => id === team.project));
const tasks = computed(() => now.tasks.value.filter((task) => task.team === team.id));
const requests = computed(() => now.requests.value.filter((request) => request.team === team.id));
const job = computed(() => tasks.value.find(({ key }) => key === selected) ?? requests.value.find(({ key }) => key === selected));
const select = (key?: string) => changePath(teamPath(team.key, key));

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
const isRemoving = ref(false);
const remove = () => run(async () => {
  await call("remove");
  changePath("teams");
});
</script>

<template>
  <div class="team" :class="{ 'has-selected': job }">
    <section class="card work" :aria-label="team.name">
      <h2 class="card-heading">
        <button type="button" class="quiet" aria-label="All teams" @click="changePath('teams')">‹</button>
        <span class="name">{{ team.name }}</span><small v-if="project">{{ project.name }}</small>
        <button v-if="team.paused" type="button" class="primary" :disabled="isBusy" @click="run(() => call('goOn'))">Go on</button>
        <button v-else type="button" class="danger" title="Every agent is interrupted, and nobody begins with anything" :disabled="isBusy" @click="run(() => call('stop'))">Stop all</button>
        <button type="button" class="quiet" :aria-pressed="isRemoving" title="Its agents end, and what has been done stays in the log" @click="isRemoving = !isRemoving">Remove</button>
      </h2>
      <p v-if="team.paused" class="notice">The team is stopped. Nobody works until you let it go on.</p>
      <p v-if="isRemoving" class="notice">Its agents end. What they have done stays in the log. <button type="button" class="danger" @click="remove">Remove {{ team.name }}</button> <button type="button" class="quiet" @click="isRemoving = false">Cancel</button></p>
      <form v-if="!isAdding" class="ask" @submit.prevent="ask">
        <textarea v-model="wanted" rows="2" required aria-label="What do you want?" placeholder="What do you want?" @keydown.enter.exact.prevent="wanted.trim() && ask()" />
        <button class="primary" :disabled="isBusy || !wanted.trim()">Ask the team</button>
        <button type="button" @click="isAdding = true">Add a task</button>
      </form>
      <form v-else class="add" @submit.prevent="add">
        <label>Title<input v-model="task.title" required maxlength="200" /></label>
        <label>Description<textarea v-model="task.description" rows="4" placeholder="What is to change, and what it must fulfil" /></label>
        <label class="check"><input v-model="task.ready" type="checkbox" />It is described well enough to begin</label>
        <div><button class="primary" :disabled="isBusy">Add the task</button> <button type="button" class="quiet" @click="isAdding = false">Cancel</button></div>
      </form>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <BoardView v-if="team.plan" :columns="team.plan.columns" :tasks="tasks" :requests="requests" :agents="agents" :questions="questions" :selected="selected" @select="select" />
    </section>
    <JobView v-if="job" :key="job.id" :job="job" :team="team" :tasks="tasks" :agents="agents" :questions="questions" @close="select()" @select="select" />
  </div>
</template>

<style scoped>
.team { display: grid; flex: 1; gap: 0.8rem; grid-template-columns: minmax(0, 1fr); min-height: 0; }
.has-selected { grid-template-columns: minmax(0, 1fr) minmax(18rem, 26rem); }
.work { display: flex; flex-direction: column; min-height: 0; overflow: auto; }
.name { overflow: hidden; text-overflow: ellipsis; }
h2 small { color: var(--f1-quiet); flex: 1; font-weight: 400; }
.notice { background: var(--f1-raised); margin: 0; padding: 0.6rem 1rem; }
[role="alert"] { color: var(--f1-bad); margin: 0 1rem; }
.ask { align-items: end; display: flex; flex-wrap: wrap; gap: 0.4rem; padding: 0.7rem 0.8rem; }
.ask textarea { flex: 1 1 16rem; resize: vertical; }
.add { display: grid; gap: 0.6rem; max-width: 44rem; padding: 0.8rem; }
label { display: grid; gap: 0.2rem; }
label.check { align-items: center; display: flex; gap: 0.5rem; }
textarea { width: 100%; }
@media (max-width: 900px) {
  .team, .has-selected { grid-template-columns: minmax(0, 1fr); }
  .has-selected .work { display: none; }
}
</style>

<script setup lang="ts">
/** All about a task or a user request: what waits for the person, what has been said about it, and what it changes. */
import { computed, ref, watch } from "vue";
import { momentText } from "@f1/sdk";
import { ProgressText, tellEditing, useF1, useViewPath } from "@f1/sdk/vue";
import { agentPath } from "./address.ts";
import DetailText from "./DetailText.vue";
import QuestionCard from "./QuestionCard.vue";
import { useAction } from "./use-action.ts";
import { keyOf, type ShownAgent, type ShownQuestion } from "./use-agents.ts";
import { inShort, isAbout, numberOf, stateNames, type ShownRequest, type ShownTask, type ShownTeam } from "./use-teams.ts";

const { job, team, tasks, agents, questions } = defineProps<{ job: ShownTask | ShownRequest; team: ShownTeam; tasks: readonly ShownTask[]; agents: readonly ShownAgent[]; questions: readonly ShownQuestion[] }>();
const emit = defineEmits<{ close: []; select: [key: string] }>();
const f1 = useF1();
const changePath = useViewPath();
const { isBusy, problem, run } = useAction();
const call = (name: string, given: Record<string, unknown> = {}) => f1.call(`${job.id}:calls.${name}`, given);
const task = computed(() => ("column" in job ? job : undefined));
const column = computed(() => team.plan.columns.find(({ key }) => key === task.value?.column));
const label = computed(() => `${task.value ? "Task" : "User request"} ${numberOf(job.key)}`);
const agent = computed(() => agents.find(({ id }) => id === job.member));
/** The agent that made the task, if it was one. */
const maker = computed(() => agents.find(({ id }) => id === task.value?.madeBy));
const parts = computed(() => (task.value ? [] : tasks.filter(({ request }) => request === job.id)));
/** A user request has used what its tasks have, besides what it took to refine it. */
const tokens = computed(() => parts.value.reduce((sum, { tokensUsed }) => sum + tokensUsed, job.tokensUsed));
/** What must be answered before it goes on, also what its agent asks. */
const waiting = computed(() => questions.filter((question) => isAbout(question, job) || (job.member !== undefined && question.member === job.member)));

const changes = ref<string>();
const showChanges = () => run(async () => (changes.value = (await call("changes")) as string));
// What was shown is not true any more when somebody else has worked on it.
watch(() => task.value?.column, () => (changes.value = undefined));

const isEditing = ref(false);
const given = ref({ title: "", description: "" });
function edit() {
  given.value = { title: job.name, description: job.description };
  isEditing.value = true;
}
tellEditing(() => isEditing.value && (given.value.title !== job.name || given.value.description !== job.description));
const save = () => run(async () => {
  await call("save", { ...given.value });
  isEditing.value = false;
});
const move = (event: Event) => {
  const select = event.target as HTMLSelectElement;
  void run(() => call("move", { column: select.value })).then(() => (select.value = task.value?.column ?? ""));
};
const isRemoving = ref(false);
</script>

<template>
  <section class="card job" :aria-label="label">
    <h2 class="card-heading"><span>{{ label }}</span><button type="button" class="quiet" aria-label="Close" @click="emit('close')">✕</button></h2>
    <div class="content">
      <h3 v-if="!isEditing">{{ job.name }}</h3>
      <p class="state">
        <template v-if="column">{{ column.name }}</template><template v-else-if="'state' in job">{{ stateNames[job.state] }}</template>
        <template v-if="agent">, assigned to <button type="button" class="link" @click="changePath(agentPath(agent.key))">{{ agent.name }}</button></template>
      </p>
      <p v-if="job.resume !== undefined && job.hold === undefined" class="state" role="status">Queued, since the limit of agents at once is reached. It starts automatically.</p>
      <p v-if="task?.preparing" class="state"><ProgressText text="Preparing the folder" /> F1 runs <code>{{ task.preparing }}</code>. The agent starts after that.</p>
      <QuestionCard v-for="question in waiting" :key="question.id" :question="question" />
      <template v-if="task && column?.type === 'describe'"><button type="button" class="primary begin" :disabled="isBusy" @click="run(() => call('move', { column: team.plan.columns[1]!.key }))">Mark as ready</button></template>

      <form v-if="isEditing" @submit.prevent="save">
        <label>Title<input v-model="given.title" required maxlength="200" /></label>
        <label>Description<textarea v-model="given.description" rows="10" /></label>
        <div><button class="primary" :disabled="isBusy">Save</button> <button type="button" class="quiet" @click="isEditing = false">Cancel</button></div>
      </form>
      <template v-else>
        <h4>Description <button v-if="task && column?.type !== 'done'" type="button" class="link" @click="edit">Edit</button></h4>
        <p class="text">{{ job.description || "No description" }}</p>
      </template>

      <template v-if="parts.length">
        <h4>Its tasks</h4>
        <button v-for="part in parts" :key="part.id" type="button" class="quiet part" @click="emit('select', part.key)">{{ numberOf(part.key) }} {{ part.name }}<small>{{ team.plan.columns.find(({ key }) => key === part.column)?.name }}</small></button>
      </template>

      <template v-if="task?.notes.length">
        <h4>Comments</h4>
        <div v-for="note in task.notes" :key="note.at" class="note" :class="{ back: note.isBack }">
          <small>{{ note.from }}{{ note.isBack ? " sent it back" : "" }}, {{ momentText(note.at) }}</small>
          <p class="text">{{ note.text }}</p>
        </div>
      </template>
      <template v-else-if="job.result"><h4>Result</h4><p class="text">{{ job.result }}</p></template>

      <template v-if="task?.folder && column?.type !== 'done'">
        <h4>Changes</h4>
        <DetailText v-if="changes" :text="changes" is-git />
        <p v-else-if="changes === ''" class="quiet-text">Nothing has been committed yet. It is when the agent reports.</p>
        <button type="button" :disabled="isBusy" @click="showChanges">{{ changes === undefined ? "Show changes" : "Refresh" }}</button>
        <ProgressText v-if="isBusy" text="Loading" />
      </template>

      <dl>
        <template v-if="task?.request"><dt>Part of</dt><dd><button type="button" class="link" @click="emit('select', keyOf(task.request))">User request {{ numberOf(task.request) }}</button></dd></template>
        <template v-if="task?.waitsFor.length"><dt>After</dt><dd>Task {{ task.waitsFor.map(numberOf).join(", ") }}</dd></template>
        <dt>Tokens</dt><dd>{{ inShort(tokens) }}</dd>
        <dt>Created</dt><dd>{{ momentText(job.created) }}{{ maker ? ` by ${maker.name}` : "" }}</dd>
        <template v-if="job.finished"><dt>Finished</dt><dd>{{ momentText(job.finished) }}</dd></template>
        <template v-if="task?.folder && column?.type !== 'done'"><dt>Folder</dt><dd><code>{{ task.folder }}</code></dd></template>
      </dl>

      <div class="buttons">
        <label v-if="task && column?.type !== 'done'">Move to<select :value="task.column" :disabled="isBusy" @change="move"><option v-for="each in team.plan.columns.filter(({ type }) => type !== 'done')" :key="each.key" :value="each.key">{{ each.name }}</option></select></label>
        <button v-if="!isRemoving" type="button" class="danger" @click="isRemoving = true">Remove</button>
        <template v-else>
          <span>{{ task ? "Its folder and its branch stay." : "Its tasks are removed too." }}</span>
          <button type="button" class="danger" @click="run(() => call('remove')).then((isGone) => isGone && emit('close'))">Remove {{ label }}</button>
          <button type="button" class="quiet" @click="isRemoving = false">Cancel</button>
        </template>
      </div>
      <p v-if="problem" role="alert">{{ problem }}</p>
    </div>
  </section>
</template>

<style scoped>
.job { display: flex; flex-direction: column; min-height: 0; }
h2 span { flex: 1; }
.content { display: flex; flex-direction: column; gap: calc(var(--f1-step) * 2.5); min-height: 0; overflow: auto; padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4) calc(var(--f1-step) * 4); }
.content > * { flex: none; }
h3, h4, p, dl, dd { margin: 0; }
h3 { font-size: var(--f1-text-large); overflow-wrap: anywhere; }
h4 { color: var(--f1-quiet); font-size: var(--f1-text-small); margin-top: calc(var(--f1-step) * 1.5); }
.state, small, dt, .quiet-text, .buttons span { color: var(--f1-quiet); }
.text { overflow-wrap: anywhere; white-space: pre-wrap; }
.link { background: none; border: 0; color: var(--f1-accent); font: inherit; min-height: 0; padding: 0; text-decoration: underline; }
.begin { align-self: start; }
.note { border-left: 3px solid var(--f1-line); padding-left: calc(var(--f1-step) * 2.5); }
.note.back { border-color: var(--f1-warning); }
.part { display: flex; gap: calc(var(--f1-step) * 2.5); justify-content: space-between; text-align: left; }
form { display: grid; gap: calc(var(--f1-step) * 2.5); }
label { display: grid; gap: var(--f1-step); }
textarea { width: 100%; }
dl { display: grid; font-size: var(--f1-text-normal); gap: var(--f1-step) calc(var(--f1-step) * 3); grid-template-columns: auto minmax(0, 1fr); }
dd { overflow-wrap: anywhere; }
.buttons { align-items: end; display: flex; flex-wrap: wrap; gap: calc(var(--f1-step) * 2); }
[role="alert"] { color: var(--f1-bad); }
</style>

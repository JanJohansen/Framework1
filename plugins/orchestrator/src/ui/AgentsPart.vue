<script setup lang="ts">
/** All agents, and the one that is selected. */
import { computed, ref } from "vue";
import { Icon, ProgressText, tellEditing, useF1, useViewPath } from "@f1/sdk/vue";
import AgentView from "./AgentView.vue";
import { agentPath, agentPlaceIn, debuggerPath, entryTypes } from "./address.ts";
import { useAction } from "./use-action.ts";
import { keyOf, statusNames, useAgents } from "./use-agents.ts";

/** `selected` is what the address has after the part, such as `member-3`, `member-3/12` with the position of an entry, or `new`. */
const { selected } = defineProps<{ selected?: string }>();
const f1 = useF1();
const changePath = useViewPath();
const { agents, definitions, questions } = useAgents();
const place = computed(() => agentPlaceIn(selected));
const showInDebugger = (entry: number) => changePath(debuggerPath({ entry, types: entryTypes.map(({ type }) => type) }));
const agent = computed(() => agents.value.find(({ key }) => key === place.value.key));
const questionsOf = (id: string) => questions.value.filter(({ member }) => member === id);

const { isBusy, problem, run } = useAction();
const given = ref({ name: "", definition: "", folder: "" });
tellEditing(() => selected === "new" && Object.values(given.value).some((value) => value !== ""));
async function make() {
  await run(async () => {
    const id = (await f1.call("orchestrator/members:calls.create", { ...given.value })) as string;
    given.value = { name: "", definition: "", folder: "" };
    changePath(`agents/${keyOf(id)}`);
  });
}
</script>

<template>
  <div class="part" :class="{ 'has-selected': agent || selected === 'new' }">
    <section class="card list" aria-label="All agents">
      <h2 class="card-heading"><span>Agents</span><button type="button" class="with-icon" @click="changePath('agents/new')"><Icon name="add" />New agent</button></h2>
      <p v-if="!agents.length" class="quiet-text">There are no agents yet.</p>
      <button v-for="each in agents" :key="each.id" type="button" class="quiet entry" :class="{ selected: each.key === place.key }" @click="changePath(agentPath(each.key))">
        <span class="name">{{ each.name }}</span>
        <span class="status" :class="each.status">{{ statusNames[each.status] }}</span>
        <span class="doing">{{ each.problem ?? each.doing ?? "No activity yet" }}</span>
      </button>
    </section>
    <AgentView v-if="agent" :key="agent.id" :agent="agent" :questions="questionsOf(agent.id)" :selected="place.entry" @show-in-debugger="showInDebugger">
      <template #before><button type="button" class="quiet back" aria-label="All agents" @click="changePath('agents')">‹</button></template>
    </AgentView>
    <section v-else-if="selected === 'new'" class="card new" aria-label="New agent">
      <h2 class="card-heading"><button type="button" class="quiet back" aria-label="All agents" @click="changePath('agents')">‹</button>New agent</h2>
      <p v-if="!definitions.length">An agent is made from a definition, and there is none yet. <button type="button" @click="changePath('configuration/new')">Create a definition</button></p>
      <form v-else @submit.prevent="make">
        <label>Definition<select v-model="given.definition" required><option value="" disabled>Choose a definition</option><option v-for="{ id, name } in definitions" :key="id" :value="id">{{ name }}</option></select></label>
        <label>Name<input v-model="given.name" required maxlength="80" placeholder="Developer 1" /></label>
        <label>Folder<input v-model="given.folder" spellcheck="false" placeholder="An empty folder of its own" /><small>The whole path of an existing folder on the computer of F1, such as that of a project. The agent can read all of it, and asks before it reads anything outside it.</small></label>
        <p v-if="problem" role="alert">{{ problem }}</p>
        <button class="primary" :disabled="isBusy">Create agent</button><ProgressText v-if="isBusy" text="Creating" />
      </form>
    </section>
    <section v-else class="card new nothing"><p>{{ selected ? "This agent is not there any more. What it did is in the debugger." : agents.length ? "Choose an agent." : "Create an agent, and give it a task." }}</p></section>
  </div>
</template>

<style scoped>
.part { display: grid; flex: 1; gap: calc(var(--f1-step) * 3); grid-template-columns: minmax(12rem, 18rem) minmax(0, 1fr); min-height: 0; }
.list { display: flex; flex-direction: column; min-height: 0; overflow: auto; }
.list .card-heading span { flex: 1; }
.entry { border-bottom: 1px solid var(--f1-line); border-radius: 0; display: grid; gap: 0 calc(var(--f1-step) * 2); grid-template-columns: minmax(0, 1fr) auto; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4); text-align: left; }
.entry.selected { background: var(--f1-selected); }
.name { font-weight: 550; }
.status { font-size: var(--f1-text-small); }
.working { color: var(--f1-good); }
.waiting { color: var(--f1-warning); }
.free, .doing, .quiet-text, small { color: var(--f1-quiet); }
.stopped, [role="alert"] { color: var(--f1-bad); }
.doing { font-size: var(--f1-text-small); grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.quiet-text, .new > p { margin: calc(var(--f1-step) * 4); }
.new { align-self: start; }
.nothing { color: var(--f1-quiet); }
form { display: grid; gap: calc(var(--f1-step) * 3); max-width: 34rem; padding: calc(var(--f1-step) * 4); }
form p { margin: 0; }
label { display: grid; gap: var(--f1-step); }
.primary { justify-self: start; }
.back { display: none; }
@media (max-width: 700px) {
  .part { grid-template-columns: minmax(0, 1fr); }
  .has-selected .list { display: none; }
  .nothing { display: none; }
  .back { display: block; }
}
</style>

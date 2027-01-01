<script setup lang="ts">
/** The form that makes a team. Without a team definition, it makes the usual ones first. */
import { computed, ref } from "vue";
import { ProgressText, tellEditing, useF1, useViewPath } from "@f1/sdk/vue";
import { teamPath } from "./address.ts";
import { useAction } from "./use-action.ts";
import { keyOf } from "./use-agents.ts";
import { useProjects } from "./use-projects.ts";
import { useTeams } from "./use-teams.ts";

const f1 = useF1();
const changePath = useViewPath();
const projects = useProjects();
const { plans } = useTeams();
const harnesses = f1.subscribe({ type: "harness-type@1", online: true });
const { isBusy, problem, run } = useAction();
const given = ref({ name: "", project: "", definition: "" });
tellEditing(() => given.value.name !== "");
const harness = ref("simple-harness");
/** The first one is chosen until the user chooses, since there is often only one. */
const project = computed({ get: () => given.value.project || (projects.value[0]?.id ?? ""), set: (id) => (given.value.project = id) });
const definition = computed({ get: () => given.value.definition || (plans.value[0]?.id ?? ""), set: (id) => (given.value.definition = id) });

const makeUsual = () => run(() => f1.call("orchestrator/team-definitions:calls.makeUsual", { harness: harness.value, models: [] }));
const make = () => run(async () => changePath(teamPath(keyOf((await f1.call("orchestrator/teams:calls.create", { name: given.value.name, project: project.value, definition: definition.value })) as string))));
</script>

<template>
  <section class="card form" aria-label="New team">
    <h2 class="card-heading"><button type="button" class="quiet" aria-label="All teams" @click="changePath('teams')">‹</button>New team</h2>
    <form v-if="!plans.length" @submit.prevent="makeUsual">
      <p>A team is made from a definition, and there is none yet. The usual ones are a team for software, with a project manager, two developers and a tester, and a single developer. Their agents can be changed under Configuration.</p>
      <label>Harness<select v-model="harness"><option v-for="(each, id) in harnesses.data" :key="id" :value="String(id).split('/')[0]">{{ each.name }}</option></select></label>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <div class="buttons"><button class="primary" :disabled="isBusy">Create the default definitions</button><ProgressText v-if="isBusy" text="Creating" /></div>
    </form>
    <p v-else-if="!projects.length" class="none">A team works on a project, and there is none yet. <button type="button" @click="changePath('configuration/new-project')">Create a project</button></p>
    <form v-else @submit.prevent="make">
      <label>Project<select v-model="project"><option v-for="each in projects" :key="each.id" :value="each.id">{{ each.name }}</option></select></label>
      <label>Definition<select v-model="definition"><option v-for="each in plans" :key="each.id" :value="each.id">{{ each.name }}</option></select></label>
      <label>Name<input v-model="given.name" maxlength="80" :placeholder="plans.find(({ id }) => id === definition)?.name" /></label>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <div class="buttons"><button class="primary" :disabled="isBusy">Create team</button><ProgressText v-if="isBusy" text="Creating" /></div>
    </form>
  </section>
</template>

<style scoped src="./form.css"></style>
<style scoped>
.form { align-self: start; max-width: 50rem; width: 100%; }
.none { margin: calc(var(--f1-step) * 4); }
</style>

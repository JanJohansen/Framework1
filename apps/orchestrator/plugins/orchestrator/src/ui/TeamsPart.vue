<script setup lang="ts">
/** All teams, or the one that is open. */
import { computed } from "vue";
import { useViewPath } from "@f1/sdk/vue";
import { teamPath, teamPlaceIn } from "./address.ts";
import NewTeam from "./NewTeam.vue";
import TeamView from "./TeamView.vue";
import { useAgents } from "./use-agents.ts";
import { useProjects } from "./use-projects.ts";
import { useTeams, type ShownTeam } from "./use-teams.ts";

/** `selected` is what the address has after the part, such as `team-1`, `team-1/task-3` or `new`. */
const { selected } = defineProps<{ selected?: string }>();
const changePath = useViewPath();
const { teams, tasks } = useTeams();
const { agents, questions } = useAgents();
const projects = useProjects();
const place = computed(() => teamPlaceIn(selected));
const team = computed(() => teams.value.find(({ key }) => key === place.value.team));

const columnType = (team: ShownTeam, key: string) => team.plan?.columns.find((column) => column.key === key)?.type;
/** In a few words, how a team is getting on. */
function about(team: ShownTeam): string {
  if (team.paused) return "Stopped";
  const its = tasks.value.filter((task) => task.team === team.id);
  const open = its.filter(({ column }) => columnType(team, column) !== "done").length;
  const working = agents.value.filter(({ id, status }) => status === "working" && team.members.some((member) => member.id === id)).length;
  const waiting = questions.value.filter(({ task, member }) => its.some(({ id }) => id === task) || team.members.some(({ id }) => id === member)).length;
  return [`${open} open ${open === 1 ? "task" : "tasks"}`, `${working} working`, ...(waiting ? [waiting === 1 ? "1 thing waits for you" : `${waiting} things wait for you`] : [])].join(", ");
}
</script>

<template>
  <TeamView v-if="team" :key="team.id" :team="team" :selected="place.job" />
  <NewTeam v-else-if="selected === 'new'" />
  <section v-else class="card" aria-label="Teams">
    <h2 class="card-heading"><span>Teams</span><button type="button" class="quiet" @click="changePath('teams/new')">New team</button></h2>
    <p v-if="place.team">This team is not there any more. What it did is in the debugger.</p>
    <p v-if="!teams.length">There are no teams yet. A team works on a project, and you tell it what you want.</p>
    <button v-for="each in teams" :key="each.id" type="button" class="quiet entry" @click="changePath(teamPath(each.key))">
      <b>{{ each.name }}</b><span>{{ projects.find(({ id }) => id === each.project)?.name }}</span><small>{{ about(each) }}</small>
    </button>
  </section>
</template>

<style scoped>
section { align-self: start; max-width: 50rem; width: 100%; }
h2 span { flex: 1; }
p { color: var(--f1-quiet); margin: 1rem; }
.entry { border-bottom: 1px solid var(--f1-line); border-radius: 0; display: grid; gap: 0 1rem; grid-template-columns: minmax(0, 1fr) auto; padding: 0.6rem 1rem; text-align: left; width: 100%; }
span, small { color: var(--f1-quiet); font-weight: 400; }
small { grid-column: 1 / -1; }
</style>

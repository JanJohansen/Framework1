<script setup lang="ts">
/** The projects, the agent definitions, the team definitions and the model providers, and a form for the one that is selected. */
import { computed } from "vue";
import { ModelProviderDetails, ModelProviderList } from "@f1/model-providers-sdk";
import { Icon, useIsOffered, useViewPath } from "@f1/sdk/vue";
import DefinitionForm from "./DefinitionForm.vue";
import ProjectForm from "./ProjectForm.vue";
import TeamEditor from "./TeamEditor.vue";
import { useAgents } from "./use-agents.ts";
import { useProjects } from "./use-projects.ts";
import { agentData } from "./use-plan-editor.ts";
import { useTeams } from "./use-teams.ts";

/** `selected` is what the address has after the part, such as `definition-2`, `project-1`, `model-provider-unsloth`, or `new`, `new-project` and `new-team` for a new one. After a team definition, it has the selected agent, such as `team-definition-1/developer`. */
const { selected: rest } = defineProps<{ selected?: string }>();
const selected = computed(() => rest?.split("/")[0]);
const selectedAgent = computed(() => rest?.split("/")[1]);
const changePath = useViewPath();
const { definitions } = useAgents();
const projects = useProjects();
const { plans } = useTeams();
const teamDefinition = computed(() => plans.value.find(({ key }) => key === selected.value));
const definition = computed(() => definitions.value.find(({ key }) => key === selected.value));
const project = computed(() => projects.value.find(({ key }) => key === selected.value));
/** The plugin Model providers shows them. The key of the one that is open, or `new`. */
const hasProviders = useIsOffered(ModelProviderList);
const providerStart = "model-provider-";
const provider = computed(() => (selected.value?.startsWith(providerStart) ? selected.value.slice(providerStart.length) : undefined));
const openProvider = (key?: string) => changePath(key === undefined ? "configuration" : `configuration/${providerStart}${key}`);
const isOpen = computed(() => provider.value !== undefined || definition.value !== undefined || project.value !== undefined || teamDefinition.value !== undefined || ["new", "new-project", "new-team"].includes(selected.value ?? ""));
/** While a team is drawn, an agent definition can be dragged into it. */
const isDrawing = computed(() => teamDefinition.value !== undefined || selected.value === "new-team");
</script>

<template>
  <div class="part" :class="{ 'has-selected': isOpen }">
    <div class="lists">
      <section class="card list" aria-label="Projects">
        <h2 class="card-heading"><span>Projects</span><button type="button" class="with-icon" @click="changePath('configuration/new-project')"><Icon name="add" />New project</button></h2>
        <p v-if="!projects.length" class="quiet-text">There are none yet. A project is a folder that a team works on. It can begin empty.</p>
        <button v-for="each in projects" :key="each.id" type="button" class="quiet entry" :class="{ selected: each.key === selected }" @click="changePath(`configuration/${each.key}`)">
          <span class="name">{{ each.name }}</span><span class="about">{{ each.folder }}</span>
        </button>
      </section>
      <section class="card list" aria-label="Agent definitions">
        <h2 class="card-heading"><span>Agent definitions</span><button type="button" class="with-icon" @click="changePath('configuration/new')"><Icon name="add" />New definition</button></h2>
        <p v-if="!definitions.length" class="quiet-text">There are none yet. A definition says what an agent is to be, and can be used for many.</p>
        <button v-for="each in definitions" :key="each.id" type="button" class="quiet entry" :draggable="isDrawing" @dragstart="(event) => event.dataTransfer?.setData(agentData, each.id)" :class="{ selected: each.key === selected }" @click="changePath(`configuration/${each.key}`)">
          <span class="name">{{ each.name }}</span><span class="about">{{ each.role }}</span>
        </button>
      </section>
      <section v-if="definitions.length" class="card list" aria-label="Team definitions">
        <h2 class="card-heading"><span>Team definitions</span><button type="button" class="with-icon" @click="changePath('configuration/new-team')"><Icon name="add" />New team</button></h2>
        <button v-for="each in plans" :key="each.id" type="button" class="quiet entry" :class="{ selected: each.key === selected }" @click="changePath(`configuration/${each.key}`)"><span class="name">{{ each.name }}</span></button>
      </section>
      <ModelProviderList v-if="hasProviders" :selected="provider" @select="openProvider" />
      <p v-else class="quiet-text">The models come from the plugin Model providers, which is not running. An administrator can add it in <a href="#/admin">Admin</a>.</p>
    </div>
    <ProjectForm v-if="project || selected === 'new-project'" :key="selected" :project="project">
      <template #before><button type="button" class="quiet back" aria-label="All of the configuration" @click="changePath('configuration')">‹</button></template>
    </ProjectForm>
    <TeamEditor v-else-if="isDrawing && definitions.length" :key="selected" :definition="teamDefinition" :definitions="definitions" :selected="selectedAgent">
      <template #before><button type="button" class="quiet back" aria-label="All of the configuration" @click="changePath('configuration')">‹</button></template>
    </TeamEditor>
    <DefinitionForm v-else-if="definition || selected === 'new'" :key="selected" :definition="definition">
      <template #before><button type="button" class="quiet back" aria-label="All of the configuration" @click="changePath('configuration')">‹</button></template>
    </DefinitionForm>
    <div v-else-if="provider !== undefined && hasProviders" class="provider">
      <button type="button" class="quiet back" aria-label="All of the configuration" @click="changePath('configuration')">‹</button>
      <ModelProviderDetails :key="provider" :selected="provider" @select="openProvider" />
    </div>
  </div>
</template>

<style scoped>
.part { display: grid; flex: 1; gap: calc(var(--f1-step) * 3); grid-template-columns: minmax(12rem, 18rem) minmax(0, 1fr); min-height: 0; }
.lists { display: flex; flex-direction: column; gap: calc(var(--f1-step) * 3); min-height: 0; overflow: auto; }
.list { display: flex; flex: none; flex-direction: column; }
.list .card-heading span { flex: 1; }
.entry { border-bottom: 1px solid var(--f1-line); border-radius: 0; display: grid; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4); text-align: left; }
.entry.selected { background: var(--f1-selected); }
.name { font-weight: 550; }
.about, .quiet-text { color: var(--f1-quiet); font-size: var(--f1-text-small); }
.about { overflow-wrap: anywhere; }
.quiet-text { margin: calc(var(--f1-step) * 4); }
.provider { min-height: 0; overflow: auto; }
.back { display: none; }
@media (max-width: 700px) {
  .part { grid-template-columns: minmax(0, 1fr); }
  .has-selected .lists { display: none; }
  .back { display: block; }
}
</style>

<script setup lang="ts">
/** The view of the plugin with its parts. Which one is open, and what is selected in it, is in the web address, such as `#/orchestrator/agents/member-3`. */
import { computed } from "vue";
import { useViewPath, ViewTemplate } from "@f1/sdk/vue";
import { parts, placeIn } from "./address.ts";
import AgentsPart from "./AgentsPart.vue";
import ConfigurationPart from "./ConfigurationPart.vue";
import DebuggerPart from "./DebuggerPart.vue";
import OverviewPart from "./OverviewPart.vue";
import { useIsAdministrator } from "./use-agents.ts";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const isAdministrator = useIsAdministrator();
const place = computed(() => placeIn(path));
const open = computed(() => parts.find((part) => part.path === place.value.part)!);
</script>

<template>
  <ViewTemplate title="Agents">
    <template #toolbar>
      <div class="parts" role="group" aria-label="Part">
        <button v-for="part in parts" :key="part.path" type="button" :title="part.about" :aria-pressed="open === part" :class="{ selected: open === part }" @click="changePath(part.path)">{{ part.name }}</button>
      </div>
    </template>
    <div class="content">
      <p v-if="isAdministrator === false" class="notice">This browser is not an administrator, so it cannot see what agents have done, nor control them. An administrator can make it one in Admin.</p>
      <OverviewPart v-if="open.path === 'overview'" />
      <AgentsPart v-else-if="open.path === 'agents'" :selected="place.rest" />
      <DebuggerPart v-else-if="open.path === 'debugger'" :selected="place.rest" />
      <ConfigurationPart v-else-if="open.path === 'configuration'" :selected="place.rest" />
      <section v-else class="card" :aria-label="open.name">
        <h2 class="card-heading">{{ open.name }}</h2>
        <p>{{ open.about }} will be here.</p>
      </section>
    </div>
  </ViewTemplate>
</template>

<style scoped>
.parts { display: flex; flex-wrap: wrap; gap: 0.25rem; }
.selected { background: var(--f1-selected); outline: 1px solid var(--f1-accent); }
.content { display: flex; flex-direction: column; height: 100%; min-height: 26rem; }
.notice { background: var(--f1-raised); border-radius: var(--f1-radius); margin: 0 0 0.8rem; padding: 0.6rem 0.9rem; }
section p { color: var(--f1-quiet); margin: 1rem; }
</style>

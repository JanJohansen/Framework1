<script setup lang="ts">
/** The view of the plugin with its parts. Which one is open, and what is selected in it, is in the web address, such as `#/orchestrator/agents/member-3`. */
import { computed } from "vue";
import { TabsControl, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import { parts, placeIn } from "./address.ts";
import AgentsPart from "./AgentsPart.vue";
import ConfigurationPart from "./ConfigurationPart.vue";
import DebuggerPart from "./DebuggerPart.vue";
import OverviewPart from "./OverviewPart.vue";
import TeamsPart from "./TeamsPart.vue";
import { useIsAdministrator } from "./use-agents.ts";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const isAdministrator = useIsAdministrator();
const place = computed(() => placeIn(path));
const open = computed(() => parts.find((part) => part.path === place.value.part)!);
const tabs = parts.map(({ path: value, name, about: hint }) => ({ value, name, hint }));
</script>

<template>
  <ViewTemplate title="Agents">
    <template #toolbar>
      <TabsControl :model-value="open.path" label="Part" :tabs="tabs" @update:model-value="(part) => changePath(part)" />
    </template>
    <div class="content">
      <p v-if="isAdministrator === false" class="notice">This browser is not an administrator, so it cannot see what agents have done, nor control them. An administrator can make it one in Admin.</p>
      <OverviewPart v-if="open.path === 'overview'" />
      <AgentsPart v-else-if="open.path === 'agents'" :selected="place.rest" />
      <DebuggerPart v-else-if="open.path === 'debugger'" :selected="place.rest" />
      <TeamsPart v-else-if="open.path === 'teams'" :selected="place.rest" />
      <ConfigurationPart v-else :selected="place.rest" />
    </div>
  </ViewTemplate>
</template>

<style scoped>
.content { display: flex; flex-direction: column; height: 100%; min-height: 26rem; }
.notice { background: var(--f1-raised); border-radius: var(--f1-radius); margin: 0 0 calc(var(--f1-step) * 3); padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3.5); }
</style>

<script setup lang="ts">
/** Where the owner lets in new devices, and decides what the others and the plugins may do, and handles backups. Everyone else can only read it. */
import { computed, ref } from "vue";
import { AdminPartTemplate } from "@f1/admin-sdk";
import { ProgressText, provideTemplateInside, TabsControl, useFills, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import AdminPart from "./AdminPart.vue";
import AvailablePlugins from "./AvailablePlugins.vue";
import BackupPart from "./BackupPart.vue";
import ClientRow from "./ClientRow.vue";
import LogPart from "./LogPart.vue";
import { groupUnused, isLastAdministrator } from "./clients.ts";
import PluginRow from "./PluginRow.vue";
import RemoveClients from "./RemoveClients.vue";
import { useAdministration } from "./use-administration.ts";
import RefusedClients from "./RefusedClients.vue";
import RunningVersion from "./RunningVersion.vue";
import WaitingClient from "./WaitingClient.vue";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const { own, isLoaded, waiting, refused, approved, plugins, available, isAdministrator, hasNewVersion, canChange } = useAdministration();
provideTemplateInside(AdminPartTemplate, AdminPart);
/** The parts that other plugins have here. */
const parts = useFills(AdminPartTemplate);
const unused = computed(() => groupUnused(approved.value, own.value));
const isRemoving = ref(false);
/** The first has no path of its own. */
const tabs = computed(() => [
  { value: "", name: "Clients and plugins" },
  { value: "backup", name: "Backup" },
  { value: "version", name: "Version", ...(hasNewVersion.value && { sign: "warning" as const }) },
  { value: "log", name: "Log" },
]);
const open = computed(() => tabs.value.find(({ value }) => value === path)?.value ?? "");
</script>

<template>
  <ViewTemplate title="Admin">
    <template #toolbar>
      <TabsControl :model-value="open" label="Parts of Admin" :tabs="tabs" @update:model-value="(value) => changePath(value)" />
    </template>
    <p v-if="!isLoaded"><ProgressText text="Loading" /></p>
    <template v-else>
      <p v-if="!isAdministrator && open !== 'log'" class="notice">This browser is not an administrator, so nothing can be changed here. An administrator can make it one, in the list of clients.</p>
      <RunningVersion v-if="open === 'version'" shows-version :can-change="canChange" />
      <LogPart v-else-if="open === 'log'" :plugins="plugins" />
      <BackupPart v-else-if="open === 'backup'" class="backup" :can-change="canChange" />
      <template v-else>
        <!-- First, since it is why an administrator was led here. -->
        <RunningVersion :can-change="canChange" />
        <ul v-if="waiting.length > 0" class="waiting" aria-label="Waiting for approval">
          <WaitingClient v-for="client in waiting" :key="client.id" :client="client" :can-change="canChange" />
        </ul>
        <section class="card" aria-label="Clients">
          <h2 class="card-heading">Clients</h2>
          <table>
            <thead>
              <tr><th>Name</th><th>Administrator</th><th>Enabled</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              <ClientRow v-for="client in approved" :key="client.id" :client="client" :can-change="canChange" :is-own="client.id === own?.id" :is-last="isLastAdministrator(client, approved)" />
            </tbody>
          </table>
          <p v-if="unused.length > 0"><button type="button" :disabled="!canChange" @click="isRemoving = true">Remove those not used …</button></p>
          <RefusedClients v-if="refused.length > 0" :clients="refused" :can-change="canChange" />
          <RemoveClients v-if="isRemoving" :groups="unused" @close="isRemoving = false" />
        </section>
        <section class="card" aria-label="Plugins">
          <h2 class="card-heading">Plugins</h2>
          <table>
            <thead>
              <tr><th>Name</th><th>Enabled</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              <PluginRow v-for="plugin in plugins" :key="plugin.id" :plugin="plugin" :can-change="canChange" />
            </tbody>
          </table>
          <AvailablePlugins :plugins="available" :can-change="canChange" />
        </section>
        <component :is="part.component" v-for="part in parts" :key="`${part.plugin} ${part.type}`" :can-change="canChange" />
      </template>
    </template>
  </ViewTemplate>
</template>

<style scoped>
section {
  margin: 0 auto;
  max-width: 60rem;
}

section:not(.backup) > :not(h2, table) {
  margin-inline: calc(var(--f1-step) * 4);
}

section:not(.backup) > p {
  margin-block: calc(var(--f1-step) * 3);
}

section + section {
  margin-top: calc(var(--f1-step) * 4);
}

/* The colour of a row reaches the edge of the card. */
table :is(th, :deep(td)):first-child {
  padding-left: calc(var(--f1-step) * 4);
}

table :is(th, :deep(td)):last-child {
  padding-right: calc(var(--f1-step) * 3);
}

/* The border of the card is below the last row already. */
tbody :deep(tr:last-child td) {
  border-bottom: none;
}

p {
  margin: 0 0 calc(var(--f1-step) * 1.5);
}

.notice,
.waiting {
  margin: 0 auto calc(var(--f1-step) * 4);
  max-width: 60rem;
}

.notice {
  color: var(--f1-warning);
}

.waiting {
  display: grid;
  gap: calc(var(--f1-step) * 2);
  list-style: none;
  padding: 0;
}

/* The names get the room that is left. */
th:not(:first-child) {
  text-align: center;
  white-space: nowrap;
  width: 1px;
}

table :deep(td:not(:first-child)) {
  text-align: center;
}

@media (max-width: 700px) {
  th {
    font-size: var(--f1-text-small);
    padding-inline: var(--f1-step);
  }
}
</style>

<script setup lang="ts">
/** Where the owner lets in new devices, and decides what the others and the plugins may do, and handles backups. Everyone else can only read it. */
import { computed, ref } from "vue";
import { AdminPartTemplate } from "@f1/admin-sdk";
import { provideTemplateInside, useFills, ViewTemplate } from "@f1/sdk/vue";
import AdminPart from "./AdminPart.vue";
import AvailablePlugins from "./AvailablePlugins.vue";
import BackupPart from "./BackupPart.vue";
import ClientRow from "./ClientRow.vue";
import { groupUnused, isLastAdministrator } from "./clients.ts";
import PluginRow from "./PluginRow.vue";
import RemoveClients from "./RemoveClients.vue";
import { useAdministration } from "./use-administration.ts";
import RunningVersion from "./RunningVersion.vue";
import WaitingClient from "./WaitingClient.vue";

const { own, isLoaded, waiting, approved, plugins, available, isAdministrator, canChange } = useAdministration();
provideTemplateInside(AdminPartTemplate, AdminPart);
/** The parts that other plugins have here. */
const parts = useFills(AdminPartTemplate);
const unused = computed(() => groupUnused(approved.value, own.value));
const isRemoving = ref(false);
</script>

<template>
  <ViewTemplate title="Admin">
    <p v-if="!isLoaded">Loading …</p>
    <template v-else>
      <RunningVersion :can-change="canChange" />
      <p v-if="!isAdministrator" class="notice">This browser is not an administrator, so nothing can be changed here. An administrator can make it one, in the list of clients.</p>
      <section class="card" aria-label="Waiting for approval">
        <h2 class="card-heading">Waiting for approval</h2>
        <p v-if="waiting.length === 0">Nobody is waiting.</p>
        <template v-else>
          <p>Compare the code with the one on the device.</p>
          <ul>
            <WaitingClient v-for="client in waiting" :key="client.id" :client="client" :can-change="canChange" />
          </ul>
        </template>
      </section>
      <section class="card" aria-label="Clients">
        <h2 class="card-heading">Clients</h2>
        <table>
          <thead>
            <tr><th>Name</th><th>Administrator</th><th>Enabled</th></tr>
          </thead>
          <tbody>
            <ClientRow v-for="client in approved" :key="client.id" :client="client" :can-change="canChange" :is-own="client.id === own?.id" :is-last="isLastAdministrator(client, approved)" />
          </tbody>
        </table>
        <p v-if="unused.length > 0"><button type="button" :disabled="!canChange" @click="isRemoving = true">Remove those not used …</button></p>
        <RemoveClients v-if="isRemoving" :groups="unused" @close="isRemoving = false" />
      </section>
      <section class="card" aria-label="Plugins">
        <h2 class="card-heading">Plugins</h2>
        <table>
          <thead>
            <tr><th>Name</th><th>Enabled</th><th>Health</th></tr>
          </thead>
          <tbody>
            <PluginRow v-for="plugin in plugins" :key="plugin.id" :plugin="plugin" :can-change="canChange" />
          </tbody>
        </table>
        <AvailablePlugins :plugins="available" :can-change="canChange" />
      </section>
      <component :is="part.component" v-for="part in parts" :key="`${part.plugin} ${part.type}`" :can-change="canChange" />
      <BackupPart class="backup" :can-change="canChange" />
    </template>
  </ViewTemplate>
</template>

<style scoped>
section {
  margin: 0 auto;
  max-width: 60rem;
}

section:not(.backup) > :not(h2) {
  margin-inline: 1rem;
}

section:not(.backup) > :is(p, ul) {
  margin-block: 0.75rem;
}

table {
  width: calc(100% - 2rem);
}

/* What is before the backups can belong to another plugin. */
section + section,
section.backup {
  margin-top: 1rem;
}

/* The border of the card is below the last row already. */
tbody :deep(tr:last-child td) {
  border-bottom: none;
}

p {
  margin: 0 0 0.35rem;
}

.notice {
  color: var(--f1-warning);
  margin-bottom: 1rem;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

/* The names get the room that is left. */
th:not(:first-child) {
  width: 6.5rem;
}

@media (max-width: 700px) {
  th {
    font-size: 0.7rem;
    padding-inline: 0.25rem;
  }

  th:not(:first-child) {
    width: 4.5rem;
  }
}
</style>

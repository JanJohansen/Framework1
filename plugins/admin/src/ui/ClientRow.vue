<script setup lang="ts">
/** An approved client in the table. */
import { computed, ref } from "vue";
import { momentText } from "@f1/sdk";
import { IconButton, SwitchControl } from "@f1/sdk/vue";
import { aboutClient, type ShownClient } from "./clients.ts";
import RemoveClients from "./RemoveClients.vue";
import RenameClient from "./RenameClient.vue";
import type { ShownRole } from "./roles.ts";
import { useCalls } from "./use-calls.ts";

const { client, canChange, isLast } = defineProps<{
  client: ShownClient;
  roles: readonly ShownRole[];
  canChange: boolean;
  /** Whether this is the browser that shows the page. */
  isOwn: boolean;
  /** Whether it is the last administrator, which must stay one. */
  isLast: boolean;
}>();
const { call, problem } = useCalls(() => client.id);
/** When F1 refuses it, the list shows the role that the client has. */
async function changeRole(event: Event) {
  const list = event.target as HTMLSelectElement;
  await call("setRole", { role: list.value });
  if (problem.value !== undefined) list.value = client.role;
}
const isAsking = ref(false);
const isRenaming = ref(false);
/** Tells the clients apart for a screen reader, since two browsers without a name can have the same title. */
const label = computed(() => client.givenName ?? client.name);
const about = computed(() => aboutClient(client));
const connected = computed(() => {
  if (client.connections > 0) return client.connections === 1 ? "Connected" : `Connected ${client.connections} times`;
  // F1 did not save it from the beginning.
  return client.lastConnected === undefined ? "Not connected, and not known since when" : `Last connected ${momentText(client.lastConnected, "minutes")}`;
});
</script>

<template>
  <tr :class="{ disabled: client.isDisabled }">
    <td>
      <div>
        <span class="name">{{ client.title }}</span> <small v-if="isOwn" class="own">This browser</small>
        <small v-if="about" class="line">{{ about }}</small>
        <small class="line">{{ connected }}</small>
      </div>
      <RenameClient v-if="isRenaming" :client="client" @close="isRenaming = false" />
      <RemoveClients v-if="isAsking" :groups="[{ title: '', clients: [client] }]" @close="isAsking = false" />
    </td>
    <td :title="isLast ? 'The last administrator must stay one' : undefined">
      <select :value="client.role" :aria-label="`Role of ${label}`" :disabled="!canChange || isLast" @change="changeRole">
        <option v-for="role in roles" :key="role.id" :value="role.id" :title="role.description">{{ role.name }}</option>
      </select>
    </td>
    <td :title="isLast ? 'The last administrator cannot be disabled' : undefined">
      <SwitchControl :model-value="!client.isDisabled" :label="`${label} is enabled`" :disabled="!canChange || isLast" @update:model-value="(value) => call('setDisabled', { value: !value })" />
    </td>
    <td>
      <div class="buttons">
        <IconButton icon="rename" title="Rename" :disabled="!canChange" :label="`Rename ${label}`" @click="isRenaming = true" />
        <!-- Not for one's own browser, which would shut out whoever clicks it, nor for the last administrator, which F1 refuses. -->
        <IconButton v-if="!isOwn && !isLast" icon="remove" title="Remove" is-danger :disabled="!canChange" :label="`Remove ${label}`" @click="isAsking = true" />
      </div>
    </td>
  </tr>
  <!-- In a row of its own, since there is little room for a text under the name on a phone. -->
  <tr v-if="problem"><td colspan="4" class="problem" role="alert">{{ problem }}</td></tr>
</template>

<style scoped>
/* The heading of the column says what is on. */
td {
  --f1-switch-text: none;
}

td:first-child {
  overflow-wrap: anywhere;
}

.disabled .name {
  color: var(--f1-quiet);
  text-decoration: line-through;
}

small {
  color: var(--f1-quiet);
}

.line {
  display: block;
}

.own {
  background: var(--f1-raised);
  border-radius: 100vmax;
  padding: calc(var(--f1-step) / 2) calc(var(--f1-step) * 2);
}

.name {
  font-weight: 600;
}

.buttons {
  display: flex;
}

@media (max-width: 700px) {
  .buttons {
    flex-direction: column;
  }
}

.problem {
  color: var(--f1-bad);
}
</style>

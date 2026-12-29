<script setup lang="ts">
/** An approved client in the table. */
import { computed, ref } from "vue";
import { momentText } from "@f1/sdk";
import { SwitchControl } from "@f1/sdk/vue";
import { aboutClient, type ShownClient } from "./clients.ts";
import IconButton from "./IconButton.vue";
import RemoveClients from "./RemoveClients.vue";
import RenameClient from "./RenameClient.vue";
import { useCalls } from "./use-calls.ts";

const { client, canChange, isLast } = defineProps<{
  client: ShownClient;
  canChange: boolean;
  /** Whether this is the browser that shows the page. */
  isOwn: boolean;
  /** Whether it is the last administrator, which must stay one. */
  isLast: boolean;
}>();
const { call, problem } = useCalls(() => client.id);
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
      <div class="client">
        <div class="about">
          <span class="name">{{ client.title }}</span> <small v-if="isOwn">This browser</small>
          <small v-if="about" class="line">{{ about }}</small>
          <small class="line">{{ connected }}</small>
        </div>
        <div class="buttons">
          <IconButton icon="rename" title="Rename" :disabled="!canChange" :label="`Rename ${label}`" @click="isRenaming = true" />
          <!-- Not for one's own browser, which would shut out whoever clicks it, nor for the last administrator, which F1 refuses. -->
          <IconButton v-if="!isOwn && !isLast" icon="remove" title="Remove" :disabled="!canChange" :label="`Remove ${label}`" @click="isAsking = true" />
        </div>
      </div>
      <RenameClient v-if="isRenaming" :client="client" @close="isRenaming = false" />
      <RemoveClients v-if="isAsking" :groups="[{ title: '', clients: [client] }]" @close="isAsking = false" />
    </td>
    <td :title="isLast ? 'The last administrator must stay one' : undefined">
      <SwitchControl :model-value="client.isAdministrator" :label="`${label} is an administrator`" :disabled="!canChange || isLast" @update:model-value="(value) => call('setAdministrator', { value })" />
    </td>
    <td :title="isLast ? 'The last administrator cannot be disabled' : undefined">
      <SwitchControl :model-value="!client.isDisabled" :label="`${label} is enabled`" :disabled="!canChange || isLast" @update:model-value="(value) => call('setDisabled', { value: !value })" />
    </td>
  </tr>
  <!-- In a row of its own, since there is little room for a text under the name on a phone. -->
  <tr v-if="problem"><td colspan="3" class="problem" role="alert">{{ problem }}</td></tr>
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

/* The buttons are beside the name when there is room, and otherwise below it, as on a phone. */
.client {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 1rem;
}

.about {
  flex: 1 1 9rem;
  min-width: 0;
}

.buttons {
  display: flex;
  margin-left: auto;
}

.problem {
  color: var(--f1-bad);
}
</style>

<script setup lang="ts">
/** An approved client in the table. */
import AskingSwitch from "./AskingSwitch.vue";
import type { ShownClient } from "./clients.ts";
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
</script>

<template>
  <tr :class="{ disabled: client.isDisabled }">
    <td>
      <span class="name">{{ client.name }}</span> <small v-if="isOwn">This browser</small>
      <small v-if="client.description" class="description">{{ client.description }}</small>
      <!-- It cannot be undone, so it is offered only for a client that is disabled already. -->
      <button v-if="client.isDisabled" type="button" :disabled="!canChange" :aria-label="`Withdraw the approval of ${client.name}`" @click="call('withdraw')">Withdraw</button>
    </td>
    <td>{{ client.connections }}</td>
    <td :title="isLast ? 'The last administrator must stay one' : undefined">
      <AskingSwitch :is-on="client.isAdministrator" :label="`${client.name} is an administrator`" :disabled="!canChange || isLast" @ask="(value) => call('setAdministrator', { value })" />
    </td>
    <td :title="isLast ? 'The last administrator cannot be disabled' : undefined">
      <AskingSwitch :is-on="!client.isDisabled" :label="`${client.name} is enabled`" :disabled="!canChange || isLast" @ask="(value) => call('setDisabled', { value: !value })" />
    </td>
  </tr>
  <!-- In a row of its own, since there is little room for a text under the name on a phone. -->
  <tr v-if="problem"><td colspan="4" class="problem" role="alert">{{ problem }}</td></tr>
</template>

<style scoped>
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

.description,
button {
  display: block;
}

button {
  margin: 0.25rem 0;
}

.problem {
  color: var(--f1-bad);
}
</style>

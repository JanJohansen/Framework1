<script setup lang="ts">
/** The part of Admin with the AI agents that may use F1, where an administrator adds one. Each is a client too, so it is disabled and withdrawn among the clients. */
import { computed, ref } from "vue";
import { AdminPartTemplate } from "@f1/admin-sdk";
import { momentText } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { agentsId, agentType } from "../types/index.ts";
import AddAgent from "./AddAgent.vue";
import { addressOfServer } from "./connecting.ts";
import ConnectProgram from "./ConnectProgram.vue";

defineProps<{ canChange: boolean }>();

const f1 = useF1();
const port = f1.subscribe(`${agentsId}:outputs.port.value`);
const agents = f1.subscribe({ type: agentType }, ["outputs.lastUsed"]);
const clients = f1.subscribe({ type: "client@1" }, ["outputs.waiting", "outputs.disabled"]);
const isAdding = ref(false);
const { hostname } = location;
const address = computed(() => (typeof port.data === "number" ? addressOfServer(hostname, port.data) : undefined));

const rows = computed(() =>
  Object.values(agents.data)
    .map(({ id, name, outputs }) => {
      const client = id.slice(id.indexOf("/") + 1);
      const { waiting, disabled } = clients.data[`client/${client}`]?.outputs ?? {};
      const lastUsed = outputs.lastUsed?.value;
      const state = waiting?.value === true ? "Waits for approval" : disabled?.value === true ? "Disabled" : lastUsed === undefined ? "Not used yet" : `Last used ${momentText(lastUsed, "minutes")}`;
      return { id, client, name: name ?? client, state };
    })
    .sort((first, second) => first.name.localeCompare(second.name)),
);
</script>

<template>
  <AdminPartTemplate title="Agents">
    <p>An AI agent, such as Claude or a model on your own computer, can look around in F1. It cannot change anything in the home. What it reads is sent to the service that runs the model, unless that is your own computer.</p>
    <ul v-if="rows.length > 0" aria-label="Agents that have been added">
      <li v-for="row in rows" :key="row.id">
        <span class="name">{{ row.name }}<small>{{ row.client }}</small></span>
        <span class="state">{{ row.state }}</span>
      </li>
    </ul>
    <p v-if="rows.length > 0" class="quiet-text">To shut one out, disable it among the clients above.</p>
    <p v-if="address === undefined" class="quiet-text">Agents cannot connect right now. The list of plugins says why.</p>
    <button type="button" :disabled="!canChange || address === undefined" @click="isAdding = true">Add an agent</button>
    <AddAgent v-if="isAdding && address" :address="address" @close="isAdding = false" />
    <details v-if="address">
      <summary>How to connect a program</summary>
      <p class="quiet-text">The key was shown when the agent was added. If it is lost, add another agent.</p>
      <ConnectProgram :address="address" />
    </details>
  </AdminPartTemplate>
</template>

<style scoped>
p {
  margin: 0 0 0.75rem;
}

details {
  margin-top: 1rem;
}

summary {
  cursor: pointer;
  margin-bottom: 0.75rem;
}

ul {
  list-style: none;
  margin: 0 0 0.75rem;
  padding: 0;
}

li {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  justify-content: space-between;
  padding-block: 0.5rem;
}

.name {
  overflow-wrap: anywhere;
}

small {
  display: block;
}

small,
.state,
.quiet-text {
  color: var(--f1-quiet);
}

.state {
  font-variant-numeric: tabular-nums;
}
</style>

<script setup lang="ts">
/** The part of Admin with the AI agents that may use F1, where an administrator adds one. Each is a client too, so it is disabled and withdrawn among the clients. */
import { computed, ref } from "vue";
import { AdminPartTemplate } from "@f1/admin-sdk";
import { useF1 } from "@f1/sdk/vue";
import { agentsId, agentType } from "../types/index.ts";
import AddAgent from "./AddAgent.vue";
import AgentRow from "./AgentRow.vue";
import { addressOfServer } from "./connecting.ts";
import ConnectProgram from "./ConnectProgram.vue";

defineProps<{ canChange: boolean }>();

const f1 = useF1();
const port = f1.subscribe(`${agentsId}:outputs.port.value`);
const agents = f1.subscribe({ type: agentType });
/** The address when the window was opened. It stays, since the window has a key that cannot be shown again. */
const addingAt = ref<string>();
const { hostname } = location;
const address = computed(() => (typeof port.data === "number" ? addressOfServer(hostname, port.data) : undefined));

const sorted = computed(() => Object.values(agents.data).sort((first, second) => (first.name ?? first.id).localeCompare(second.name ?? second.id)));
</script>

<template>
  <AdminPartTemplate title="Agents">
    <p>An AI agent, such as Claude or a model on your own computer, can look around in F1, and make dashboards, flows and script types. It cannot control a device, and a flow that it has made does nothing until you deploy it. What it reads is sent to the service that runs the model, unless that is your own computer.</p>
    <ul v-if="sorted.length > 0" aria-label="Agents that have been added">
      <AgentRow v-for="{ id } in sorted" :key="id" :id="id" :can-change="canChange" />
    </ul>
    <p v-if="sorted.length > 0" class="quiet-text">With Look, an agent can only read. With Make, it can also make and change. To shut one out, disable it among the clients above.</p>
    <p v-if="address === undefined" class="quiet-text">Agents cannot connect right now. The list of plugins says why.</p>
    <button type="button" :disabled="!canChange || address === undefined" @click="addingAt = address">Add an agent</button>
    <AddAgent v-if="addingAt" :address="addingAt" @close="addingAt = undefined" />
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

.quiet-text {
  color: var(--f1-quiet);
}
</style>

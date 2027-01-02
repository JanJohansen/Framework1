<script setup lang="ts">
/** The part of Admin with the AI agents that may use F1, where an administrator adds one. Each is a client too, so it is disabled and withdrawn among the clients. */
import { computed, ref } from "vue";
import { AdminPartTemplate } from "@f1/admin-sdk";
import { useF1 } from "@f1/sdk/vue";
import { mcpId, agentType } from "../types/index.ts";
import AddAgent from "./AddAgent.vue";
import AgentRow from "./AgentRow.vue";
import { addressOfServer } from "./connecting.ts";
import ConnectProgram from "./ConnectProgram.vue";

defineProps<{ canChange: boolean }>();

const f1 = useF1();
const port = f1.subscribe(`${mcpId}:outputs.port.value`);
const agents = f1.subscribe({ type: agentType });
/** The address when the window was opened. It stays, since the window has a key that cannot be shown again. */
const addingAt = ref<string>();
const { hostname } = location;
const address = computed(() => (typeof port.data === "number" ? addressOfServer(hostname, port.data) : undefined));

const sorted = computed(() => Object.values(agents.data).sort((first, second) => (first.name ?? first.id).localeCompare(second.name ?? second.id)));
</script>

<template>
  <AdminPartTemplate title="MCP">
    <p>An AI agent, such as Claude or a model on your own computer, can connect to F1 with MCP, the Model Context Protocol. It can read everything, and create dashboards, flows and script types. With a higher level, it can also control devices and deploy flows. What it reads is sent to the service that runs the model, unless that is your own computer.</p>
    <ul v-if="sorted.length > 0" aria-label="Agents that have been added">
      <AgentRow v-for="{ id } in sorted" :key="id" :id="id" :can-change="canChange" />
    </ul>
    <template v-if="sorted.length > 0">
      <dl class="quiet-text">
        <dt>Look</dt>
        <dd>It can only read.</dd>
        <dt>Make</dt>
        <dd>It can also create and change dashboards, drafts of flows and script types. A flow does nothing until you deploy it.</dd>
        <dt>Control</dt>
        <dd>It can also control devices, such as turning on a lamp.</dd>
        <dt>Run</dt>
        <dd>It can also deploy flows. A script in a flow can do whatever the computer lets it, so give this only to an agent that you trust.</dd>
      </dl>
      <p class="quiet-text">The role Agent, under <a href="#/admin/roles/agent">Roles</a>, says which objects agents can use. To keep one out of reach, such as a freezer, give it the user tag “protected” in the Explorer, which the role has a rule for. No agent can then control it, or draw or deploy a flow that has a link to it. To block an agent temporarily, disable it under Clients above. To remove it, choose “Remove” there.</p>
    </template>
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
  margin: 0 0 calc(var(--f1-step) * 3);
}

details {
  margin-top: calc(var(--f1-step) * 4);
}

summary {
  cursor: pointer;
  margin-bottom: calc(var(--f1-step) * 3);
}

ul {
  list-style: none;
  margin: 0 0 calc(var(--f1-step) * 3);
  padding: 0;
}

dl {
  display: grid;
  gap: var(--f1-step) calc(var(--f1-step) * 4);
  grid-template-columns: auto 1fr;
  margin: 0 0 calc(var(--f1-step) * 3);
}

dt {
  color: var(--f1-text);
}

dd {
  margin: 0;
}

.quiet-text {
  color: var(--f1-quiet);
}
</style>

<script setup lang="ts">
/** The clients that an administrator has refused. They are folded away, since nothing has to be done about them. Each can be let ask again, if it was refused by mistake. */
import { momentText } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { ref } from "vue";
import { aboutClient, type ShownClient } from "./clients.ts";

defineProps<{ clients: readonly ShownClient[]; canChange: boolean }>();
const f1 = useF1();
const problem = ref("");

/** The client is then gone from this list, and with it whatever belongs to it. */
async function letAskAgain({ id }: ShownClient) {
  problem.value = "";
  try {
    await f1.call(`${id}:calls.setRefused`, { value: false });
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  }
}
</script>

<template>
  <details>
    <summary>Refused, {{ clients.length }}</summary>
    <ul aria-label="Refused clients">
      <li v-for="client in clients" :key="client.id">
        <span class="who"><span class="name">{{ client.title }}</span><small>{{ [aboutClient(client), client.lastConnected !== undefined && `Last tried ${momentText(client.lastConnected, "minutes")}`].filter(Boolean).join(", ") }}</small></span>
        <button type="button" :disabled="!canChange" :title="client.connections > 0 ? 'It then waits for approval again' : 'It is removed, and requests approval when it connects again'" @click="letAskAgain(client)">Let it ask again</button>
      </li>
    </ul>
    <p v-if="problem" role="alert">{{ problem }}</p>
  </details>
</template>

<style scoped>
details {
  margin-bottom: calc(var(--f1-step) * 3);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 4);
  justify-content: space-between;
  padding-block: calc(var(--f1-step) * 1.5);
}

.who {
  display: grid;
  min-width: 0;
  overflow-wrap: anywhere;
}

.name {
  font-weight: 600;
}

small {
  color: var(--f1-quiet);
}

button {
  flex: none;
}
</style>

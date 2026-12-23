<script setup lang="ts">
/** A client that waits for approval, with what it can be recognised by. */
import type { ShownClient } from "./clients.ts";
import { useCalls } from "./use-calls.ts";

const { client, canChange } = defineProps<{ client: ShownClient; canChange: boolean }>();
const { call, problem } = useCalls(() => client.id);
</script>

<template>
  <li>
    <strong v-if="client.code" class="code">{{ client.code }}</strong>
    <span class="who">{{ client.name }}<small v-if="client.description">{{ client.description }}</small></span>
    <span class="choices">
      <button type="button" :disabled="!canChange" @click="call('approve', { administrator: true })">Approve as administrator</button>
      <button type="button" class="primary" :disabled="!canChange" @click="call('approve')">Approve</button>
    </span>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
  </li>
</template>

<style scoped>
li {
  align-items: center;
  background: var(--f1-raised);
  border-radius: var(--f1-radius);
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  padding: 0.6rem 0.75rem;
}

li + li {
  margin-top: 0.4rem;
}

.code {
  font-size: 1.2rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.who {
  flex: 1 1 8rem;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  display: block;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-space);
}

.problem {
  color: var(--f1-bad);
  flex-basis: 100%;
  margin: 0;
}
</style>

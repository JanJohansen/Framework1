<script setup lang="ts">
/** A client that waits for approval, with what it can be recognised by. An administrator approves or refuses it. */
import { ref } from "vue";
import { Icon } from "@f1/sdk/vue";
import { aboutClient, longestName, type ShownClient } from "./clients.ts";
import type { ShownRole } from "./roles.ts";
import { useCalls } from "./use-calls.ts";

const { client, canChange } = defineProps<{ client: ShownClient; roles: readonly ShownRole[]; canChange: boolean }>();
const { call, problem } = useCalls(() => client.id);
const name = ref("");
const role = ref("role/guest");
const approve = () => call("approve", { role: role.value, ...(name.value.trim() && { name: name.value }) });
</script>

<template>
  <li class="card">
    <span class="device" aria-hidden="true"><Icon name="device" /></span>
    <div class="who">
      <h2>{{ client.title }} wants to be approved</h2>
      <small v-if="aboutClient(client)">{{ aboutClient(client) }}</small>
      <span v-if="client.code">Check that it shows this code:</span>
    </div>
    <strong v-if="client.code" class="code">{{ client.code }}</strong>
    <div class="choices">
      <input v-model="name" :aria-label="`Name of ${client.name}`" placeholder="Name, such as Tablet on the wall" autocomplete="off" :maxlength="longestName" :disabled="!canChange" />
      <label>Role <select v-model="role" :disabled="!canChange"><option v-for="each in roles" :key="each.id" :value="each.id" :title="each.description">{{ each.name }}</option></select></label>
      <button type="button" title="Refuses the browser or device. It does not request approval again" :disabled="!canChange" @click="call('setRefused', { value: true })">Refuse</button>
      <button type="button" class="primary" :disabled="!canChange" @click="approve">Approve</button>
    </div>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
  </li>
</template>

<style scoped>
/* Somebody stands beside the device and waits, so it is what one sees first. */
li {
  align-items: center;
  background: color-mix(in oklab, var(--f1-accent) 26%, var(--f1-card));
  border: 2px solid var(--f1-accent);
  display: grid;
  gap: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
  grid-template-columns: auto minmax(0, 1fr) auto;
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.device {
  background: var(--f1-accent);
  border-radius: var(--f1-radius);
  color: var(--f1-on-accent);
  display: grid;
  font-size: var(--f1-text-title);
  height: 3rem;
  place-items: center;
  width: 3rem;
}

.who {
  overflow-wrap: anywhere;
}

h2 {
  margin: 0;
}

.who > * {
  display: block;
}

.code {
  font-family: var(--f1-code-font);
  font-size: var(--f1-text-number);
  letter-spacing: 0.06em;
  white-space: nowrap;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
  grid-column: 1 / -1;
}

button:not(.primary) {
  background: var(--f1-surface);
}

button:not(.primary):hover:enabled {
  background: color-mix(in srgb, var(--f1-surface), var(--f1-text) 10%);
}

label {
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  min-height: var(--f1-control);
}

.choices > input {
  flex: 1 1 14rem;
  min-width: 0;
}

.problem {
  grid-column: 1 / -1;
  margin: 0;
}

@media (max-width: 700px) {
  .code {
    grid-column: 1 / -1;
    text-align: center;
  }

  label {
    flex: 1 0 100%;
  }

  .choices button {
    flex: 1 1 auto;
  }
}
</style>

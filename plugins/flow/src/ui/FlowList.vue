<script setup lang="ts">
/** All flows, and where a new one is made. */
import { ref } from "vue";
import { useF1, ViewTemplate } from "@f1/sdk/vue";
import { engineId } from "../types/flow-types.ts";
import { useFlows } from "./use-flows.ts";
import { useRights } from "./use-rights.ts";

const emit = defineEmits<{ open: [slug: string] }>();
const f1 = useF1();
const { list, isLoaded } = useFlows(f1);
const { mayEdit } = useRights(f1);

const name = ref("");
const problem = ref("");
const isBusy = ref(false);
async function create() {
  isBusy.value = true;
  problem.value = "";
  try {
    const id = (await f1.call(`${engineId}:calls.create`, { name: name.value.trim() || "New flow" })) as string;
    emit("open", id.slice(id.indexOf("/") + 1));
  } catch (error) {
    problem.value = (error as Error).message;
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <ViewTemplate title="Flows">
    <p v-if="!isLoaded">Loading …</p>
    <div v-else class="page">
      <form v-if="mayEdit" @submit.prevent="create">
        <input v-model="name" type="text" placeholder="Name of a new flow" aria-label="Name of a new flow" />
        <button type="submit" class="primary" :disabled="isBusy">Create</button>
      </form>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <p v-if="list.length === 0" class="hint">There are no flows yet. A flow links the things in your home, such as a switch to a lamp, and decides what happens in between.</p>
      <ul v-else class="card">
        <li v-for="flow in list" :key="flow.id">
          <button type="button" class="quiet" @click="emit('open', flow.slug)">
            <span class="name">{{ flow.name }}<small v-if="flow.problem" class="problem">{{ flow.problem }}</small></span>
            <span class="status"><span :class="flow.status === 'Runs' ? 'runs' : flow.status === 'Stopped' ? 'problem' : ''">{{ flow.status }}</span><small v-if="flow.hasDraft">Has changes</small></span>
          </button>
        </li>
      </ul>
    </div>
  </ViewTemplate>
</template>

<style scoped>
.page {
  display: grid;
  gap: 1rem;
  margin: 0 auto;
  max-width: 45rem;
}

form {
  display: flex;
  gap: 0.5rem;
}

form input {
  flex: 1;
  min-width: 0;
}

p {
  margin: 0;
}

.hint {
  color: var(--f1-quiet);
}

ul {
  list-style: none;
  margin: 0;
  overflow: hidden;
  padding: 0;
}

li + li {
  border-top: 1px solid var(--f1-line);
}

li button {
  align-items: center;
  border-radius: 0;
  display: flex;
  gap: 1rem;
  justify-content: space-between;
  padding: 0.6rem 1rem;
  text-align: left;
  width: 100%;
}

.name {
  font-weight: 500;
  min-width: 0;
  overflow-wrap: anywhere;
}

small {
  display: block;
  font-weight: 400;
}

.status {
  color: var(--f1-quiet);
  flex: none;
  font-size: 0.85rem;
  text-align: right;
}

.runs {
  color: var(--f1-good);
}

.problem {
  color: var(--f1-bad);
}
</style>

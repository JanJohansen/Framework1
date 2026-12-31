<script setup lang="ts">
/** What the middle of the page has when no flow is open: how each flow is, those that have stopped first, so that one sees at once whether all is well. */
import { computed } from "vue";
import { overviewOf, type Flows } from "./use-flows.ts";
import FlowDot from "./FlowDot.vue";

const { flows } = defineProps<{ flows: Flows }>();
const emit = defineEmits<{ open: [flow: string] }>();

const listed = computed(() => overviewOf(flows.byId.value.values()));
</script>

<template>
  <section class="card overview" aria-label="All flows">
    <h2 class="card-heading">All flows</h2>
    <ul>
      <li v-for="{ id, name, status, problem, hasDraft } in listed" :key="id">
        <button type="button" class="quiet" @click="emit('open', id)">
          <FlowDot :status="status" />
          <span class="name">{{ name }}<small v-if="problem" class="problem">{{ problem }}</small></span>
          <small v-if="hasDraft" class="changed">Changed</small>
          <span class="status">{{ status }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.overview {
  margin: calc(var(--f1-step) * 4) auto;
  max-width: 48rem;
  width: calc(100% - var(--f1-step) * 8);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0 calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 1.5);
}

li + li {
  border-top: 1px solid var(--f1-line);
}

button {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2.5);
  min-height: 3rem;
  text-align: left;
  width: 100%;
}

.name {
  display: grid;
  flex: 1;
  font-weight: 550;
  min-width: 0;
  overflow-wrap: anywhere;
}

small {
  font-size: var(--f1-text-small);
  font-weight: normal;
}

.problem {
  color: var(--f1-bad);
}

.changed {
  color: var(--f1-warning);
}

.status {
  color: var(--f1-quiet);
}
</style>

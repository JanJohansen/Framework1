<script setup lang="ts">
/** How far F1 is with fetching the history from before it recorded the outputs itself, what could not be fetched, and a button for an administrator who wants it fetched again. */
import { computed, watch } from "vue";
import type { LiveObject } from "@f1/sdk";
import { fetchingOf } from "./fetching.ts";
import { outputOf, type HistoryObject } from "./overview.ts";
import type { Descriptions } from "./use-descriptions.ts";
import { useChoosing } from "./use-choosing.ts";

/** `status` is the object `f1/history`. */
const { status, objects, descriptions } = defineProps<{ status: LiveObject | undefined; objects: readonly HistoryObject[]; descriptions: Descriptions; canChange: boolean }>();
const { fetchAgain, failure, isBusy } = useChoosing();

/** When a plugin fails, it can be all of its outputs, mostly for the same reason. */
const mostListed = 20;

const fetching = computed(() => fetchingOf(status?.outputs));
const notFetched = computed(() => (status?.outputs?.notFetched?.value as { address: string; reason: string }[] | undefined) ?? []);
const names = computed(() => new Map(objects.map(({ id, name }) => [id, name])));
const listed = computed(() =>
  notFetched.value.slice(0, mostListed).map(({ address, reason }) => {
    const { object, output } = outputOf(address);
    return { address, reason, object: names.value.get(object) ?? object, output: descriptions.factsOf(object, output).label };
  }),
);
watch(notFetched, (all) => all.slice(0, mostListed).forEach(({ address }) => descriptions.ask(outputOf(address).object)), { immediate: true });
</script>

<template>
  <section class="card" aria-label="Earlier history">
    <h2 class="card-heading">Earlier history</h2>
    <div class="inside">
      <p class="about">Some plugins know what happened before F1 recorded it, and while F1 was not running. F1 asks them for it by itself, and fills only what it does not know.</p>
      <div class="now">
        <p role="status">{{ fetching.text }}</p>
        <button v-if="canChange" type="button" :disabled="isBusy || fetching.bar !== undefined" @click="fetchAgain">Fetch again</button>
      </div>
      <progress v-if="fetching.bar" :value="fetching.bar.done" :max="fetching.bar.all" aria-label="Outputs that are done" />
      <p v-if="canChange" class="about">You do not have to press “Fetch again” to keep it complete. It asks once more about everything that is still unknown, which brings back history that has been deleted, and helps when a plugin has more to give than the last time.</p>
      <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
      <template v-if="notFetched.length > 0">
        <p>{{ notFetched.length }} {{ notFetched.length === 1 ? "output" : "outputs" }} could not be fetched. F1 tries again each minute.</p>
        <ul aria-label="Not fetched">
          <li v-for="{ address, object, output, reason } in listed" :key="address" :title="address">
            <span class="what">{{ object }}, {{ output }}</span>
            <span class="failure">{{ reason }}</span>
          </li>
        </ul>
        <p v-if="notFetched.length > mostListed" class="about">And {{ notFetched.length - mostListed }} more.</p>
      </template>
    </div>
  </section>
</template>

<style scoped>
.inside {
  display: grid;
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

p {
  margin: 0;
}

.about {
  color: var(--f1-quiet);
}

.now {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
  justify-content: space-between;
}

progress {
  accent-color: var(--f1-accent);
  height: 0.6rem;
  width: 100%;
}

.failure {
  color: var(--f1-bad);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  border-top: 1px solid var(--f1-line);
  display: grid;
  gap: calc(var(--f1-step) * 0.5) calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  overflow-wrap: anywhere;
  padding-block: calc(var(--f1-step) * 2);
}

.what {
  font-weight: 550;
}

@media (max-width: 700px) {
  li {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

<script setup lang="ts">
/** The recording policies: what each does with the entries as they get older, how much is recorded with it, and its ages, which an administrator can change. */
import { ref } from "vue";
import { keptText, type RecordedOutput } from "@f1/sdk";
import { ConfigurationEditor } from "@f1/sdk/vue";
import { roomOf, sizeText } from "./overview.ts";
import type { Policies } from "./use-home.ts";

const { outputs } = defineProps<{ policies: Policies; outputs: readonly RecordedOutput[]; canChange: boolean }>();
const changed = ref<string>();
const roomFor = (policy: string) => roomOf(outputs.filter((output) => output.policy === policy));
</script>

<template>
  <section class="card" aria-label="Policies">
    <h2 class="card-heading">Policies</h2>
    <ul>
      <li v-for="{ id, name, title, description, ages } in policies.all.value" :key="id">
        <div class="policy">
          <div class="what">
            <strong>{{ title }}</strong> <span>{{ description }}</span>
            <small v-if="ages">{{ keptText(ages) }}.</small>
          </div>
          <span class="size">{{ roomFor(name).recorded }} {{ roomFor(name).recorded === 1 ? "output" : "outputs" }}<small>{{ sizeText(roomFor(name).bytes) }}, in the end about {{ sizeText(roomFor(name).expectedBytes) }}</small></span>
          <button v-if="canChange" type="button" :aria-expanded="changed === id" :aria-label="`${changed === id ? 'Close' : 'Change'} ${title}`" @click="changed = changed === id ? undefined : id">{{ changed === id ? "Close" : "Change" }}</button>
        </div>
        <ConfigurationEditor v-if="changed === id" :object="id" />
      </li>
    </ul>
  </section>
</template>

<style scoped>
ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li + li {
  border-top: 1px solid var(--f1-line);
}

.policy {
  align-items: center;
  display: grid;
  gap: 0.35rem 1rem;
  grid-template-columns: minmax(0, 1fr) auto auto;
  padding: 0.6rem 1rem;
}

.size {
  display: grid;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

small {
  color: var(--f1-quiet);
  display: block;
  font-size: 0.8rem;
}

button {
  min-width: 5.5rem;
}

@media (max-width: 700px) {
  .policy {
    grid-template-columns: minmax(0, 1fr) auto;
    padding-inline: 0.8rem;
  }

  .what {
    grid-column: 1 / -1;
  }

  .size {
    text-align: left;
  }
}
</style>

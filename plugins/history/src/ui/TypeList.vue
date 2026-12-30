<script setup lang="ts">
/** Whether everything with a type is recorded, such as all thermometers. It is closed at first, since the suggestions of the plugins are usually right. */
import { computed } from "vue";
import { typeNamesFrom, type LiveObject, type RecordingChoices, type Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import type { HistoryObject } from "./overview.ts";
import RecordingChoice from "./RecordingChoice.vue";
import { useChoosing } from "./use-choosing.ts";

const { objects } = defineProps<{ objects: readonly HistoryObject[]; canChange: boolean }>();
const f1 = useF1();
const typeNames = typeNamesFrom(f1);
const described = f1.subscribe({ type: "type@1" }, ["recording"]) as unknown as Subscription<Record<string, Pick<LiveObject, "recording">>>;
const { choose, failure, isBusy } = useChoosing();

const types = computed(() => {
  const counts = new Map<string, number>();
  for (const { types } of objects) for (const type of types) counts.set(type, (counts.get(type) ?? 0) + 1);
  return typeNames
    .choices(objects.flatMap(({ types }) => types))
    .filter(({ value }) => described.data?.[`type/${value}`] !== undefined)
    .map((type) => ({ ...type, id: `type/${type.value}`, count: counts.get(type.value)!, choices: described.data?.[`type/${type.value}`]?.recording ?? {} }));
});
const chosenCount = computed(() => types.value.filter(({ choices }) => Object.keys(choices).length > 0).length);
/** A choice for one output of a type cannot be made here, but it must be seen. */
const ownChoices = (choices: RecordingChoices) => Object.keys(choices).filter((port) => port !== "all").length;
</script>

<template>
  <details class="card" aria-label="Whole types">
    <summary class="card-heading">Whole types <small>{{ chosenCount === 0 ? "Nothing is chosen, so all are as the plugins suggest" : `${chosenCount} with a choice` }}</small></summary>
    <ul>
      <li v-for="{ id, name, value, count, choices } in types" :key="id">
        <span class="what" :title="value">{{ name }} <small>{{ count }} {{ count === 1 ? "object" : "objects" }}<template v-if="ownChoices(choices) > 0">, and {{ ownChoices(choices) }} of its outputs with a choice of its own</template></small></span>
        <RecordingChoice :label="`Everything with the type ${name}`" :chosen="choices.all" otherwise="As the plugins suggest" :can-change="canChange" :is-busy="isBusy" @choose="(isRecorded) => choose(id, 'all', isRecorded)" />
      </li>
    </ul>
    <p v-if="failure" role="alert">{{ failure }}</p>
  </details>
</template>

<style scoped>
summary {
  cursor: pointer;
  flex-wrap: wrap;
}

summary::before {
  content: "▸";
}

details[open] summary::before {
  content: "▾";
}

details:not([open]) summary {
  border-radius: calc(var(--f1-card-radius) - 1px);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-step) calc(var(--f1-step) * 4);
  justify-content: space-between;
  min-height: 2.75rem;
  padding: var(--f1-step) calc(var(--f1-step) * 4);
}

.what {
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: normal;
}

p {
  color: var(--f1-bad);
  margin: 0;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
}
</style>

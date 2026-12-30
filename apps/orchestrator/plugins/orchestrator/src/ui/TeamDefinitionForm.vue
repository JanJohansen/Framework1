<script setup lang="ts">
/** A team definition: who is in it, who gives work to whom, and its board. Only its name can be changed here. */
import { computed, ref, watch } from "vue";
import { tellEditing, useF1, useViewPath } from "@f1/sdk/vue";
import { person } from "../types/own-types.ts";
import { useAction } from "./use-action.ts";
import { keyOf, type ShownDefinition } from "./use-agents.ts";
import type { ShownPlan } from "./use-teams.ts";

const { definition, definitions } = defineProps<{ definition: ShownPlan; definitions: readonly ShownDefinition[] }>();
const f1 = useF1();
const changePath = useViewPath();
const { isBusy, problem, run } = useAction();

const name = ref(definition.name);
watch(() => definition.name, (now, before) => {
  if (name.value === before) name.value = now;
});
const isChanged = computed(() => name.value !== definition.name);
tellEditing(() => isChanged.value);

/** The name of a place is that of its agent definition. */
const nameOf = (key: string) => definitions.find(({ id }) => id === definition.plan.places.find((place) => place.key === key)?.definition)?.name ?? key;
const places = computed(() => definition.plan.places.map(({ key, count, definition: id }) => {
  const from = definition.plan.lines.filter(({ to }) => to === key).map((line) => (line.from === person ? "you" : nameOf(line.from)));
  return { key, id, count, name: nameOf(key), from: from.join(" and ") };
}));
const save = () => run(() => f1.call(`${definition.id}:calls.save`, { name: name.value, plan: definition.plan }));
const remove = () => run(async () => {
  await f1.call(`${definition.id}:calls.remove`);
  changePath("configuration");
});
</script>

<template>
  <section class="card form" :aria-label="definition.name">
    <h2 class="card-heading"><slot name="before" />{{ definition.name }}</h2>
    <form @submit.prevent="save">
      <label>Name<input v-model="name" required maxlength="80" /></label>
      <h3>Agents</h3>
      <ul>
        <li v-for="place in places" :key="place.key">
          {{ place.count }} × <button type="button" class="link" @click="changePath(`configuration/${keyOf(place.id)}`)">{{ place.name }}</button><template v-if="place.from">, with work from {{ place.from }}</template>
        </li>
      </ul>
      <h3>Board</h3>
      <ol><li v-for="column in definition.plan.columns" :key="column.key">{{ column.name }}<small v-if="column.place"> – {{ nameOf(column.place) }}</small></li></ol>
      <p class="note">The agents and the board cannot be changed on the page yet.</p>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <div class="buttons">
        <button class="primary" :disabled="isBusy || !isChanged">Save</button>
        <button type="button" class="danger" :disabled="isBusy" @click="remove">Remove</button>
      </div>
    </form>
  </section>
</template>

<style scoped src="./form.css"></style>
<style scoped>
h3 { font-size: 0.95rem; margin: 0; }
ul, ol { display: grid; gap: 0.3rem; margin: 0; padding-left: 1.4rem; }
.link { background: none; border: 0; color: var(--f1-accent); font: inherit; min-height: 0; padding: 0; text-decoration: underline; }
</style>

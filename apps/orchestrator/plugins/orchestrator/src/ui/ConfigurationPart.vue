<script setup lang="ts">
/** The agent definitions, and a form for the one that is selected. */
import { computed, ref, watch } from "vue";
import { tellEditing, useF1, useViewPath } from "@f1/sdk/vue";
import { modes, type Mode } from "@orchestrator/sdk";
import ModelsField from "./ModelsField.vue";
import { useAction } from "./use-action.ts";
import { keyOf, useAgents } from "./use-agents.ts";

/** `selected` is what the address has after the part, such as `definition-2` or `new`. */
const { selected } = defineProps<{ selected?: string }>();
const f1 = useF1();
const changePath = useViewPath();
const { definitions, agents } = useAgents();
const harnesses = f1.subscribe({ type: "harness-type@1", online: true });
const definition = computed(() => definitions.value.find(({ key }) => key === selected));
const isOpen = computed(() => definition.value !== undefined || selected === "new");
const { isBusy, problem, run } = useAction();

const empty = () => ({ name: "", role: "", canDo: "", instructions: "", harness: Object.keys(harnesses.data)[0]?.split("/")[0] ?? "simple-harness", models: [] as readonly string[], mode: "Accept edits" as Mode });
const savedNow = () => {
  if (!definition.value) return empty();
  const { name, role, canDo, instructions, harness, models, mode } = definition.value;
  return { name, role, canDo, instructions, harness, models, mode };
};
const given = ref(savedNow());
/** What the form had when it was opened or last saved. */
const before = ref(JSON.stringify(given.value));
const isChanged = computed(() => isOpen.value && JSON.stringify(given.value) !== before.value);
function begin() {
  given.value = savedNow();
  before.value = JSON.stringify(given.value);
}
watch(() => selected, begin);
// When it arrives, or somebody else saves it. What is being written here is not thrown away.
watch(definition, () => {
  if (!isChanged.value) begin();
});
tellEditing(() => isChanged.value);

const users = computed(() => agents.value.filter((agent) => agent.definition === definition.value?.id).map(({ name }) => name));
async function save() {
  const wanted = { ...given.value, models: [...given.value.models] };
  await run(async () => {
    if (definition.value) await f1.call(`${definition.value.id}:calls.save`, wanted);
    else changePath(`configuration/${keyOf((await f1.call("orchestrator/definitions:calls.create", wanted)) as string)}`);
    before.value = JSON.stringify(given.value);
  });
}
const remove = () => run(async () => {
  await f1.call(`${definition.value!.id}:calls.remove`);
  changePath("configuration");
});
</script>

<template>
  <div class="part" :class="{ 'has-selected': isOpen }">
    <section class="card list" aria-label="Agent definitions">
      <h2 class="card-heading"><span>Agent definitions</span><button type="button" class="quiet" @click="changePath('configuration/new')">New definition</button></h2>
      <p v-if="!definitions.length" class="quiet-text">There are none yet. A definition says what an agent is to be, and can be used for many.</p>
      <button v-for="each in definitions" :key="each.id" type="button" class="quiet entry" :class="{ selected: each.key === selected }" @click="changePath(`configuration/${each.key}`)">
        <span class="name">{{ each.name }}</span><span class="role">{{ each.role }}</span>
      </button>
      <p class="quiet-text">The address and the key of the program with the models are in <a href="#/admin/configuration">Admin</a>.</p>
    </section>
    <section v-if="isOpen" class="card form" :aria-label="definition?.name ?? 'New definition'">
      <h2 class="card-heading"><button type="button" class="quiet back" aria-label="All definitions" @click="changePath('configuration')">‹</button>{{ definition?.name ?? "New definition" }}</h2>
      <form @submit.prevent="save">
        <label>Name<input v-model="given.name" required maxlength="200" placeholder="Developer" /></label>
        <label>Role<input v-model="given.role" maxlength="200" placeholder="a careful software developer" /><small>It is told “You are Developer 1, …”</small></label>
        <label>What it can do<textarea v-model="given.canDo" rows="2" maxlength="1000" placeholder="Writes and changes TypeScript. Give me one task at a time, with what it must fulfil." /><small>Its colleagues are told this</small></label>
        <label>Instructions<textarea v-model="given.instructions" rows="8" maxlength="20000" /><small>It is always told this, before its task</small></label>
        <label>Harness<select v-model="given.harness"><option v-for="(each, id) in harnesses.data" :key="id" :value="String(id).split('/')[0]">{{ each.name }}</option></select></label>
        <ModelsField :models="given.models" :harness="given.harness" @change="(models) => (given.models = models)" />
        <label>Permission mode<select v-model="given.mode"><option v-for="{ value } in modes" :key="value">{{ value }}</option></select><small>{{ modes.find(({ value }) => value === given.mode)?.description }}</small></label>
        <p v-if="users.length" class="note">Used by {{ users.join(", ") }}. New instructions hold from their next session.</p>
        <p v-if="problem" role="alert">{{ problem }}</p>
        <div class="buttons">
          <button class="primary" :disabled="isBusy || !isChanged">{{ definition ? "Save" : "Make the definition" }}</button>
          <button v-if="definition" type="button" class="danger" :disabled="isBusy || users.length > 0" :title="users.length ? 'Remove the agents that use it first' : ''" @click="remove">Remove</button>
        </div>
      </form>
    </section>
  </div>
</template>

<style scoped>
.part { display: grid; flex: 1; gap: 0.8rem; grid-template-columns: minmax(12rem, 18rem) minmax(0, 1fr); min-height: 0; }
.list, .form { min-height: 0; overflow: auto; }
.list { display: flex; flex-direction: column; }
.list .card-heading span { flex: 1; }
.entry { border-bottom: 1px solid var(--f1-line); border-radius: 0; display: grid; padding: 0.5rem 1rem; text-align: left; }
.entry.selected { background: var(--f1-selected); }
.name { font-weight: 550; }
.role, small, .quiet-text, .note { color: var(--f1-quiet); font-size: 0.8rem; }
.quiet-text { margin: 1rem; }
form { display: grid; gap: 0.8rem; max-width: 44rem; padding: 1rem; }
form p { margin: 0; }
label { display: grid; gap: 0.2rem; }
textarea { resize: vertical; width: 100%; }
.buttons { display: flex; gap: 0.4rem; }
[role="alert"] { color: var(--f1-bad); }
.back { display: none; }
@media (max-width: 700px) {
  .part { grid-template-columns: minmax(0, 1fr); }
  .has-selected .list { display: none; }
  .back { display: block; }
}
</style>

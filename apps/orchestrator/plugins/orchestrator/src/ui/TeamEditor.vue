<script setup lang="ts">
/**
 * A team definition as a drawing: each agent is a node, a line says who may give work to whom, and the columns of the board are below. Nothing changes before it is
 * saved, and a team that was made from it keeps the plan that it has.
 */
import { computed, ref, watch } from "vue";
import { DrawingArea, tellEditing, useF1, useViewPath } from "@f1/sdk/vue";
import { person } from "../types/own-types.ts";
import { giveColumn, lineKey, setWorker, trimmed } from "./edit-plan.ts";
import PlanColumns from "./PlanColumns.vue";
import { useAction } from "./use-action.ts";
import { keyOf, type ShownDefinition } from "./use-agents.ts";
import { usePlanEditor } from "./use-plan-editor.ts";
import type { ShownPlan } from "./use-teams.ts";

/** Without `definition`, a new one is made. `selected` is the key of an agent in it, which the address has. */
const { definition, definitions, selected } = defineProps<{ definition?: ShownPlan; definitions: readonly ShownDefinition[]; selected?: string }>();
const f1 = useF1();
const changePath = useViewPath();
const { isBusy, problem, run } = useAction();

const editor = usePlanEditor({ saved: () => definition?.plan, nameOf: (id) => definitions.find((each) => each.id === id)?.name, ...(selected !== undefined && { selected }) });
const { plan, names, view, lines, selection, steps, actions, isChanged, isBehind, problems, change } = editor;

const savedName = computed(() => definition?.name ?? "");
const name = ref(savedName.value);
watch(savedName, (now, before) => {
  if (name.value === before) name.value = now;
});
const isUnsaved = computed(() => isChanged.value || name.value !== savedName.value);
tellEditing(() => isUnsaved.value);

const only = computed(() => (selection.value.size === 1 ? [...selection.value][0] : undefined));
const agent = computed(() => plan.value.places.find(({ key }) => key === only.value));
const agentDefinition = computed(() => definitions.find(({ id }) => id === agent.value?.definition));
const line = computed(() => plan.value.lines.find((each) => lineKey(each) === only.value));
const workColumns = computed(() => plan.value.columns.filter(({ type }) => type === "work"));
const hasWork = computed(() => workColumns.value.some(({ places }) => places?.includes(agent.value?.key ?? "")));
const isAgent = (key: string) => key !== person && names.value.has(key);
const copyable = computed(() => [...selection.value].some(isAgent));
const nameOf = (key: string) => (key === person ? "You" : (names.value.get(key) ?? key));

// The address follows what is selected, and the other way round.
const own = computed(() => `configuration/${definition ? keyOf(definition.id) : "new-team"}`);
const shownKey = computed(() => (only.value !== undefined && isAgent(only.value) ? only.value : undefined));
watch(shownKey, (key) => key !== selected && changePath(key ? `${own.value}/${key}` : own.value, { replaces: true }));
watch(() => selected, (key) => {
  if (key !== shownKey.value) selection.value = new Set(key ? [key] : []);
});

/** Adding is the only thing that this list does, so it goes back to its first line. */
function addFrom(list: HTMLSelectElement) {
  editor.add(list.value);
  list.value = "";
}
const save = () => run(async () => {
  change(trimmed(plan.value), "saving");
  const given = { name: name.value, plan: plan.value };
  if (definition) await f1.call(`${definition.id}:calls.save`, given);
  else changePath(`configuration/${keyOf((await f1.call("orchestrator/team-definitions:calls.create", given)) as string)}`);
});
const remove = () => run(async () => {
  await f1.call(`${definition!.id}:calls.remove`);
  changePath("configuration");
});
</script>

<template>
  <section class="card editor" :aria-label="definition?.name ?? 'New team definition'">
    <div class="card-heading">
      <slot name="before" />
      <input v-model="name" class="name" required maxlength="80" aria-label="Name" placeholder="Name of the team definition" />
      <select aria-label="Add an agent" @change="(event) => addFrom(event.target as HTMLSelectElement)">
        <option value="">Add an agent …</option>
        <option v-for="each in definitions" :key="each.id" :value="each.id">{{ each.name }}</option>
      </select>
      <button type="button" class="quiet" title="Undo (Ctrl+Z)" aria-label="Undo" :disabled="!steps.canUndo" @click="actions.undo()">↶</button>
      <button type="button" class="quiet" title="Redo (Ctrl+Y)" aria-label="Redo" :disabled="!steps.canRedo" @click="actions.redo()">↷</button>
      <button type="button" class="quiet" title="Puts each agent to the right of those who give it work" @click="editor.arrange()">Arrange</button>
      <button type="button" class="primary" :disabled="isBusy || !isUnsaved || !name.trim() || problems.length > 0" :title="problems[0]" @click="save">Save</button>
      <button v-if="definition" type="button" class="danger" :disabled="isBusy" @click="remove">Remove</button>
    </div>
    <p v-if="problem" role="alert">{{ problem }}</p>
    <p v-if="isBehind" class="notice">Somebody else has changed it meanwhile. If you save, your version replaces theirs.</p>
    <div class="middle">
      <DrawingArea label="Drawing of the team" :view="view" :lines="lines" :selected="selection" can-edit :actions="actions" @update:selected="(keys) => (selection = keys)">
        <template #node="{ id }">
          <button v-if="id !== person" type="button" class="port in" data-port="in" aria-label="Gets work" title="Gets work" @click="(event) => event.detail === 0 && view.choosePort({ node: id, port: 'in' })" />
          <div class="agent" :class="{ person: id === person }"><b>{{ nameOf(id) }}</b><small>{{ id === person ? "Give user requests" : (definitions.find((each) => each.id === plan.places.find(({ key }) => key === id)?.definition)?.role ?? "Its definition is gone") }}</small></div>
          <button type="button" class="port out" data-port="out" aria-label="Gives work" title="Drag to whoever gets work" @click="(event) => event.detail === 0 && view.choosePort({ node: id, port: 'out' })" />
        </template>
      </DrawingArea>
      <aside aria-label="Selection">
        <template v-if="agent">
          <h3>{{ names.get(agent.key) }}</h3>
          <p v-if="agentDefinition">{{ agentDefinition.role }}. <button type="button" class="link" @click="changePath(`configuration/${keyOf(agentDefinition.id)}`)">Open its definition</button></p>
          <fieldset>
            <legend>Works in</legend>
            <label v-for="column in workColumns" :key="column.key"><input type="checkbox" :checked="column.places?.includes(agent.key)" @change="(event) => change(setWorker(plan, column.key, agent!.key, (event.target as HTMLInputElement).checked))" />{{ column.name }}</label>
            <p v-if="!hasWork" class="quiet-text">It has no column, so it gets no tasks from the board. Its colleagues can ask it.</p>
            <button v-if="!hasWork" type="button" @click="change(giveColumn(plan, agent.key, agentDefinition?.name ?? 'Work'))">Give it a column of its own</button>
          </fieldset>
        </template>
        <template v-else-if="line">
          <h3>Line</h3>
          <p>{{ line.from === person ? `${nameOf(line.to)} gets your user requests.` : `${nameOf(line.from)} may give work to ${nameOf(line.to)}, and they can ask each other.` }}</p>
        </template>
        <p v-else-if="selection.size > 1">{{ selection.size }} are selected.</p>
        <p v-else class="quiet-text">Drag from the right side of an agent to the left side of another one, so that it may give work to it. Agent definitions can be dragged in from the list, or added above.</p>
        <div v-if="line || copyable" class="buttons">
          <button v-if="copyable" type="button" title="With the same lines and columns (Ctrl+C and Ctrl+V)" @click="editor.copySelected()">Copy</button>
          <button type="button" class="danger" @click="actions.removeSelected()">Remove {{ line ? "the line" : selection.size > 1 ? "them" : "the agent" }}</button>
        </div>
        <div v-if="problems.length" class="problems" role="status">
          <h3>Before it can be saved</h3>
          <ul><li v-for="each in problems" :key="each">{{ each }}</li></ul>
        </div>
      </aside>
    </div>
    <PlanColumns :editor="editor" />
  </section>
</template>

<style scoped>
.editor { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
.card-heading { flex-wrap: wrap; }
.name { flex: 1 1 10rem; font-weight: 600; min-width: 8rem; }
.middle { display: grid; flex: 1; grid-template-columns: minmax(0, 1fr) 15rem; min-height: 16rem; }
aside { border-left: 1px solid var(--f1-line); display: flex; flex-direction: column; gap: calc(var(--f1-step) * 2.5); overflow: auto; padding: calc(var(--f1-step) * 3); }
aside p { margin: 0; }
h3 { font-size: var(--f1-text-normal); margin: 0; }
fieldset { border: 0; display: grid; gap: calc(var(--f1-step) * 1.5); margin: 0; padding: 0; }
legend { color: var(--f1-quiet); font-size: var(--f1-text-small); padding: 0 0 var(--f1-step); }
label { align-items: center; display: flex; gap: calc(var(--f1-step) * 2); }
.buttons { display: flex; flex-wrap: wrap; gap: calc(var(--f1-step) * 1.5); }
.quiet-text { color: var(--f1-quiet); font-size: var(--f1-text-normal); }
.link { background: none; border: 0; color: var(--f1-accent); font: inherit; min-height: 0; padding: 0; text-decoration: underline; }
.problems { border-top: 1px solid var(--f1-line); margin-top: auto; padding-top: calc(var(--f1-step) * 2.5); }
.problems ul { display: grid; font-size: var(--f1-text-normal); gap: var(--f1-step); margin: var(--f1-step) 0 0; padding-left: calc(var(--f1-step) * 4.5); }
.problems h3 { color: var(--f1-warning); }
[role="alert"], .notice { margin: 0; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4); }
[role="alert"] { color: var(--f1-bad); }
.agent { align-content: center; display: grid; height: 100%; line-height: 1.3; padding: 0 calc(var(--f1-step) * 4); }
.agent > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agent small { color: var(--f1-quiet); }
.port { background: var(--f1-card); border: 2px solid var(--f1-quiet); border-radius: 50%; cursor: crosshair; height: 16px; min-height: 0; min-width: 0; padding: 0; position: absolute; top: 22px; width: 16px; }
.port:hover { border-color: var(--f1-accent); scale: 1.25; }
.in { left: -8px; }
.out { right: -8px; }
@media (max-width: 900px) {
  .editor { overflow: auto; }
  .editor > * { flex: none; }
  .card-heading { height: auto; }
  .middle { grid-template: minmax(18rem, 1fr) auto / minmax(0, 1fr); }
  aside { border-left: 0; border-top: 1px solid var(--f1-line); }
}
</style>

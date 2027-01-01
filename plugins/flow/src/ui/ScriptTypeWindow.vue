<script setup lang="ts">
/**
 * One script type, in a window over the page: what it is called, where it is used, and which of those nodes get the latest version. It opens by itself
 * after a new version, when other nodes have an earlier one.
 */
import { computed, ref, useId } from "vue";
import { ProgressText } from "@f1/sdk/vue";
import { latestOf, type ScriptType } from "../types/script-types.ts";
import type { TypeUse } from "../types/type-uses.ts";
import FlowWindow from "./FlowWindow.vue";
import ScriptNotes from "./ScriptNotes.vue";
import type { Editor } from "./use-editor.ts";
import type { ScriptTypes } from "./use-script-types.ts";

const { slug, type, types, editor, mayEdit } = defineProps<{ slug: string; type: ScriptType; types: ScriptTypes; /** The flow that is open, if one is. */ editor: Editor | undefined; mayEdit: boolean }>();
const emit = defineEmits<{ close: []; open: [flow: string]; export: [] }>();
const id = useId();
const latest = computed(() => latestOf(type).number);
const uses = computed(() => types.usesOf(slug));
const behind = computed(() => uses.value.filter(({ isBehind }) => isBehind));

/** What the user has ticked or not, by flow and node. Those that would lose something are not chosen from the start. */
const ticked = ref<Record<string, boolean>>({});
const keyOf = ({ flow, node }: TypeUse) => `${flow} ${node}`;
const isChosen = (use: TypeUse) => ticked.value[keyOf(use)] ?? (!use.isChanged && use.lost.length === 0);
const chosen = computed(() => behind.value.filter(isChosen));
function versionText({ deployed, draft }: TypeUse): string {
  if (deployed === undefined) return `Version ${draft} in the draft`;
  return draft === undefined || draft === deployed ? `Version ${deployed}` : `Runs version ${deployed}, and the draft has ${draft}`;
}

const isBusy = ref(false);
/** Whether nodes are being updated, which restarts their flows. */
const isUpdating = ref(false);
const problem = ref("");
/** The flows that could not be changed, with the reasons. */
const refused = ref<Record<string, string>>({});
const isRemoving = ref(false);
async function run(what: () => Promise<unknown>) {
  isBusy.value = true;
  problem.value = "";
  try {
    await what();
  } catch (error) {
    problem.value = (error as Error).message;
  } finally {
    isBusy.value = false;
  }
}
const update = () =>
  run(async () => {
    refused.value = {};
    isUpdating.value = true;
    const nodes = chosen.value.map(({ flow, node }) => ({ flow, node }));
    const give = () => types.updateNodes(slug, nodes);
    // The flow that is open can be among them, and what it has not saved yet must not get in the way.
    const results = editor ? await editor.whileChangedByMe(give) : await give();
    if (!results) throw new Error("No node was changed, since the draft of the flow that is open could not be saved");
    refused.value = Object.fromEntries(results.map(({ flow, problem: reason }) => [flow, reason]));
  }).finally(() => (isUpdating.value = false));
function change(what: "name" | "category" | "description", event: Event) {
  const box = event.target as HTMLInputElement;
  void run(() => types.change(slug, { [what]: box.value })).then(() => problem.value !== "" && (box.value = type[what]));
}
const remove = () =>
  run(async () => {
    await types.remove(slug);
    emit("close");
  });
</script>

<template>
  <FlowWindow :title="type.name" @close="emit('close')">
    <template #about>Script type, version {{ latest }}</template>
    <div class="fields">
      <label :for="`${id}-name`">Name</label>
      <input :id="`${id}-name`" type="text" maxlength="80" :disabled="!mayEdit" :value="type.name" @change="(event) => change('name', event)" />
      <label :for="`${id}-category`">Category</label>
      <input :id="`${id}-category`" type="text" maxlength="40" :list="`${id}-categories`" :disabled="!mayEdit" :value="type.category" @change="(event) => change('category', event)" />
      <datalist :id="`${id}-categories`"><option v-for="each in types.categories.value" :key="each" :value="each"></option></datalist>
      <label :for="`${id}-description`">Description</label>
      <input :id="`${id}-description`" type="text" :disabled="!mayEdit" :value="type.description" placeholder="What it does" @change="(event) => change('description', event)" />
    </div>
    <section v-if="type.notes || mayEdit" aria-label="Notes">
      <h3>Notes</h3>
      <ScriptNotes :slug="slug" :type="type" :types="types" :may-edit="mayEdit" />
    </section>

    <section aria-label="Where it is used">
      <h3>Where it is used</h3>
      <p v-if="uses.length === 0">Not used in any flow</p>
      <p v-else-if="behind.length > 0 && mayEdit">Choose the nodes to update to version {{ latest }}. The others keep their version, and can be updated later</p>
      <ul v-if="uses.length > 0">
        <li v-for="use in uses" :key="keyOf(use)">
          <label>
            <input v-if="mayEdit && use.isBehind" type="checkbox" :disabled="isBusy" :checked="isChosen(use)" @change="(event) => (ticked = { ...ticked, [keyOf(use)]: (event.target as HTMLInputElement).checked })" />
            <span v-else class="done" aria-hidden="true">{{ use.isBehind ? "" : "✓" }}</span>
            <span class="what">
              <strong>{{ use.nodeName }}</strong>
              <small>{{ versionText(use) }}</small>
              <small v-if="mayEdit && use.isBehind && use.isChanged" class="warning">It has been changed there, and would lose the changes</small>
              <small v-if="mayEdit && use.lost.length > 0" class="warning">It would lose the links of {{ use.lost.join(", ") }}</small>
            </span>
          </label>
          <button type="button" class="quiet flow" title="Open the flow" @click="emit('open', use.flow)">{{ use.flowName }}</button>
          <small v-if="refused[use.flow]" class="problem" role="alert">The flow was not changed. {{ refused[use.flow] }}</small>
        </li>
      </ul>
      <template v-if="behind.length > 0 && mayEdit">
        <p>The flows restart, so the script-local values of all their scripts are reinitialized. Other changes in a draft stay undeployed</p>
        <button type="button" class="primary" :disabled="isBusy || chosen.length === 0" @click="update">Update {{ chosen.length }} {{ chosen.length === 1 ? "node" : "nodes" }} to version {{ latest }}</button>
        <ProgressText v-if="isUpdating" text="Updating" />
      </template>
    </section>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>

    <footer v-if="mayEdit">
      <template v-if="isRemoving">
        <p>Remove the type with all its versions? This cannot be undone.</p>
        <button type="button" class="danger" :disabled="isBusy" @click="remove">Remove it</button>
        <button type="button" @click="isRemoving = false">Keep it</button>
      </template>
      <template v-else>
        <button type="button" class="danger" :disabled="uses.length > 0" @click="isRemoving = true">Remove the type …</button>
        <small v-if="uses.length > 0">Only when no flow uses it</small>
        <button type="button" class="export" title="Saves its latest version as a file" @click="emit('export')">Export …</button>
      </template>
    </footer>
  </FlowWindow>
</template>

<style scoped>
h3 {
  font-size: var(--f1-text-normal);
  margin: 0;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: 400;
}

.fields {
  align-items: center;
  display: grid;
  gap: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 3);
  grid-template-columns: auto minmax(0, 1fr);
}

section {
  display: grid;
  gap: calc(var(--f1-step) * 2);
}

section > button {
  justify-self: start;
}

p {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  margin: 0;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: grid;
  gap: 0 calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr) fit-content(40%);
  padding: calc(var(--f1-step) * 1.5) 0;
}

li label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2.5);
}

.done {
  color: var(--f1-good);
  flex: none;
  text-align: center;
  width: 1.1rem;
}

.what {
  display: grid;
  min-width: 0;
  overflow-wrap: anywhere;
}

.flow {
  color: var(--f1-accent);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.warning {
  color: var(--f1-warning);
}

.problem {
  color: var(--f1-bad);
}

li .problem {
  grid-column: 1 / -1;
}

footer {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2.5);
  padding-top: calc(var(--f1-step) * 4);
}

.export {
  margin-left: auto;
}

footer p {
  flex-basis: 100%;
}
</style>

<script setup lang="ts">
/**
 * One script type, in a window over the page: what it is called, where it is used, and which of those nodes get the latest version. It opens by itself
 * after a new version, when other nodes have an earlier one.
 */
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from "vue";
import { latestOf, type ScriptType } from "../types/script-types.ts";
import type { TypeUse } from "../types/type-uses.ts";
import type { Editor } from "./use-editor.ts";
import type { ScriptTypes } from "./use-script-types.ts";

const { slug, type, types, editor, mayEdit } = defineProps<{ slug: string; type: ScriptType; types: ScriptTypes; /** The flow that is open, if one is. */ editor: Editor | undefined; mayEdit: boolean }>();
const emit = defineEmits<{ close: []; open: [flow: string] }>();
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
    const nodes = chosen.value.map(({ flow, node }) => ({ flow, node }));
    const give = () => types.updateNodes(slug, nodes);
    // The flow that is open can be among them, and what it has not saved yet must not get in the way.
    const results = editor ? await editor.whileChangedByMe(give) : await give();
    if (!results) throw new Error("No node was changed, since the draft of the flow that is open could not be saved");
    refused.value = Object.fromEntries(results.map(({ flow, problem: reason }) => [flow, reason]));
  });
function change(what: "name" | "category" | "description", event: Event) {
  const box = event.target as HTMLInputElement;
  void run(() => types.change(slug, { [what]: box.value })).then(() => problem.value !== "" && (box.value = type[what]));
}
const remove = () =>
  run(async () => {
    await types.remove(slug);
    window.value?.close();
  });

const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
onBeforeUnmount(() => window.value?.close());
</script>

<template>
  <!-- The keys of the drawing would otherwise work through the window. -->
  <dialog ref="window" class="card" data-own-keys :aria-labelledby="`${id}-title`" @close="emit('close')" @click.self="window!.close()">
    <div class="inside">
      <header>
        <h2 :id="`${id}-title`">{{ type.name }} <small>Script type, version {{ latest }}</small></h2>
        <button type="button" class="quiet close" aria-label="Close" title="Close" @click="window!.close()">✕</button>
      </header>
      <div class="fields">
        <label :for="`${id}-name`">Name</label>
        <input :id="`${id}-name`" type="text" maxlength="80" :disabled="!mayEdit" :value="type.name" @change="(event) => change('name', event)" />
        <label :for="`${id}-category`">Category</label>
        <input :id="`${id}-category`" type="text" maxlength="40" :list="`${id}-categories`" :disabled="!mayEdit" :value="type.category" @change="(event) => change('category', event)" />
        <datalist :id="`${id}-categories`"><option v-for="each in types.categories.value" :key="each" :value="each"></option></datalist>
        <label :for="`${id}-description`">Description</label>
        <input :id="`${id}-description`" type="text" :disabled="!mayEdit" :value="type.description" placeholder="What it does" @change="(event) => change('description', event)" />
      </div>

      <section aria-label="Where it is used">
        <h3>Where it is used</h3>
        <p v-if="uses.length === 0">No flow has it</p>
        <p v-else-if="behind.length > 0 && mayEdit">Choose the nodes that get version {{ latest }}. The others go on as they are, and can get it later</p>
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
          <p>The flows start again, so the script-local values of all their scripts are reinitialized. Other changes in a draft stay undeployed</p>
          <button type="button" class="primary" :disabled="isBusy || chosen.length === 0" @click="update">Give {{ chosen.length }} {{ chosen.length === 1 ? "node" : "nodes" }} version {{ latest }}</button>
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
          <button type="button" :disabled="uses.length > 0" @click="isRemoving = true">Remove the type …</button>
          <small v-if="uses.length > 0">Only when no flow has it</small>
        </template>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: 0 1rem 4rem #0009;
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  padding: 0;
  width: min(40rem, 100vw - 2rem);
}

dialog::backdrop {
  background: #0008;
}

.inside {
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1fr);
  padding: 1rem 1.25rem 1.25rem;
}

header {
  align-items: start;
  display: flex;
  gap: 1rem;
  justify-content: space-between;
}

h2 {
  color: var(--f1-text);
  font-size: 1.25rem;
  margin: 0;
  overflow-wrap: anywhere;
}

h3 {
  font-size: 0.95rem;
  margin: 0;
}

small {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  font-weight: 400;
}

.close {
  flex: none;
  min-width: var(--f1-control);
  padding: 0;
}

.fields {
  align-items: center;
  display: grid;
  gap: 0.4rem 0.75rem;
  grid-template-columns: auto minmax(0, 1fr);
}

section {
  display: grid;
  gap: 0.5rem;
}

section > button {
  justify-self: start;
}

p {
  color: var(--f1-quiet);
  font-size: 0.85rem;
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
  gap: 0 0.5rem;
  grid-template-columns: minmax(0, 1fr) fit-content(40%);
  padding: 0.35rem 0;
}

li label {
  align-items: center;
  display: flex;
  gap: 0.6rem;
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
  gap: 0.6rem;
  padding-top: 1rem;
}

footer p {
  flex-basis: 100%;
}

.danger {
  border-color: var(--f1-bad);
  color: var(--f1-bad);
}
</style>

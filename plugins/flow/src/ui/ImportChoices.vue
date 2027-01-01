<script setup lang="ts">
/** What is in a file, and what the user can choose before anything is made of it. See `use-import.ts`. */
import { computed, ref, useId } from "vue";
import type { Scope } from "@f1/sdk";
import { ChoiceControl, ProgressText } from "@f1/sdk/vue";
import type { ExportFile } from "../types/export-file.ts";
import { flowTree, type FlowTree } from "../types/flow-tree.ts";
import { freeTypeName, type PlannedType, type TypeChoice } from "../types/import-plan.ts";
import { latestOf } from "../types/script-types.ts";
import { detailOf } from "./candidates.ts";
import ObjectPicker from "./ObjectPicker.vue";
import { countText } from "./texts.ts";
import { useImport } from "./use-import.ts";
import type { ScriptTypes } from "./use-script-types.ts";

const { file, startInside, f1, types } = defineProps<{ file: ExportFile; /** The folder that is chosen at first. */ startInside: string | undefined; f1: Scope; types: ScriptTypes }>();
const emit = defineEmits<{ done: [flows: readonly string[]] }>();
const id = useId();
const plan = useImport(file, f1, types, startInside);
const { planned, typeChoices, isDecided, missing, missingTypes, replacements, inside, folders } = plan;

const names = new Map(file.flows.map((flow) => [flow.id, flow.name]));
/** The flows and folders, each with how far in it is. */
const listed = (items: FlowTree, depth = 0): { key: string; name: string; isFolder: boolean; depth: number }[] =>
  items.flatMap((item) => (flowTree.isFolder(item) ? [{ key: item.folder, name: item.name, isFolder: true, depth }, ...listed(item.items, depth + 1)] : [{ key: item.flow, name: names.get(item.flow)!, isFolder: false, depth }]));
const tree = listed(file.tree);

function choicesFor({ type, here }: PlannedType) {
  return [
    { value: "version", name: `New version of “${here!.name}”, after ${latestOf(here!).number}` },
    { value: "type", name: `Another type, “${freeTypeName(type.name, types.bySlug.value.values())}”` },
  ];
}

/** The missing device that the user is choosing something for. */
const choosing = ref<string>();
const followingText = (of: string, links: number) => {
  const by = replacements.get(of);
  const left = by ? plan.linksLeftBy(of, by.definition) : 0;
  return by && left > 0 ? `${links - left} of ${countText(links, "link")} ${links === 1 ? "follows" : "follow"}` : "";
};
const withoutReplacement = computed(() => missing.value.filter((object) => !replacements.get(object.id)).length);

const isBusy = ref(false);
const problem = ref("");
async function run() {
  isBusy.value = true;
  problem.value = "";
  try {
    emit("done", await plan.run());
  } catch (error) {
    problem.value = (error as Error).message;
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <section v-if="tree.length > 0" aria-label="Flows">
    <h3>{{ countText(file.flows.length, "flow") }}</h3>
    <ul class="tree"><li v-for="item in tree" :key="item.key" :class="{ folder: item.isFolder }" :style="{ paddingLeft: `${item.depth * 1.1}rem` }">{{ item.name }}</li></ul>
    <div v-if="folders.length > 1" class="field">
      <label :for="`${id}-inside`">Import into</label>
      <ChoiceControl :id="`${id}-inside`" label="Folder" :choices="folders" :model-value="inside" @update:model-value="(folder) => (inside = folder)" />
    </div>
  </section>

  <section v-if="planned.length > 0 || missingTypes.length > 0" aria-label="Script types">
    <h3>Script types</h3>
    <ul class="rows">
      <li v-for="each in planned" :key="each.type.slug">
        <span class="what"><strong>{{ each.type.name }}</strong>
          <small v-if="each.state === 'new'">New</small>
          <small v-else-if="each.state === 'same'">Is here already</small>
          <small v-else class="warning">Differs from the one that is here</small>
        </span>
        <ChoiceControl v-if="each.state === 'different'" :label="`What to do with ${each.type.name}`" :choices="choicesFor(each)" :model-value="typeChoices[each.type.slug]" @update:model-value="(choice) => (typeChoices[each.type.slug] = choice as TypeChoice)" />
      </li>
      <li v-for="{ slug, number } in missingTypes" :key="`${slug}@${number}`"><span class="what"><strong>{{ slug }}</strong><small class="warning">Version {{ number }} is neither here nor in the file. The nodes that have it are marked, and another block can be put there</small></span></li>
    </ul>
  </section>

  <section v-if="missing.length > 0" aria-label="Missing devices">
    <h3>{{ countText(missing.length, "device") }} {{ missing.length === 1 ? "does" : "do" }} not exist here</h3>
    <p>Choose what comes in place of each one, and the links follow. This can also be done later in the flow.</p>
    <ul class="rows">
      <li v-for="object in missing" :key="object.id" :data-missing="object.id">
        <span class="what"><strong>{{ object.name }}</strong><small>{{ detailOf(object.type, object.tags, plan.objects.wording) }}. Used in {{ object.flows.join(", ") }}</small></span>
        <span class="chosen">
          <button type="button" :aria-expanded="choosing === object.id" :aria-label="`What comes in place of ${object.name}`" @click="choosing = choosing === object.id ? undefined : object.id">{{ replacements.get(object.id)?.name ?? "Choose …" }}</button>
          <button v-if="replacements.get(object.id)" type="button" class="quiet none" :aria-label="`Nothing in place of ${object.name}`" title="Leave it as missing" @click="replacements.set(object.id, undefined)">✕</button>
          <small v-if="followingText(object.id, object.links)" class="warning">{{ followingText(object.id, object.links) }}</small>
        </span>
        <ObjectPicker v-if="choosing === object.id" class="picker" :f1="f1" :objects="plan.objects" :wanted="object" :without="object.id" :links="object.links" :left-by="(definition) => plan.linksLeftBy(object.id, definition)" @choose="(by) => (replacements.set(object.id, by), (choosing = undefined))" />
      </li>
    </ul>
  </section>

  <p>
    <template v-if="file.flows.length > 0">The flows are new, and do not run until they are deployed.</template>
    Scripts can do whatever the computer that runs F1 lets them, so look at their code first if the file is from somebody else.
  </p>
  <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
  <footer>
    <button type="button" class="primary" :disabled="isBusy || !isDecided || !plan.objects.isLoaded.value" @click="run">Import</button>
    <ProgressText v-if="isBusy" text="Importing" />
    <small v-else-if="!isDecided">Choose what to do with the script types that differ</small>
    <small v-else-if="withoutReplacement > 0">{{ countText(withoutReplacement, "device") }} will be marked as missing</small>
  </footer>
</template>

<style scoped>
section {
  display: grid;
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr);
}

h3 {
  font-size: var(--f1-text-normal);
  margin: 0;
}

p,
small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  margin: 0;
}

small {
  font-size: var(--f1-text-small);
}

ul {
  list-style: none;
  margin: 0;
  overflow-wrap: anywhere;
  padding: 0;
}

.tree {
  max-height: 12rem;
  overflow: auto;
}

.folder {
  font-weight: 600;
}

.field {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 3);
}

.rows > li {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-step) calc(var(--f1-step) * 3);
  justify-content: space-between;
  padding: calc(var(--f1-step) * 1.5) 0;
}

.what {
  display: grid;
  flex: 1 1 12rem;
  min-width: 0;
}

.chosen {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-step);
  max-width: 100%;
}

.none {
  min-width: var(--f1-control);
  padding: 0;
}

.picker {
  flex-basis: 100%;
}

.warning {
  color: var(--f1-warning);
}

.problem {
  color: var(--f1-bad);
}

footer {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 3);
}
</style>

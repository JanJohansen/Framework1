<script setup lang="ts">
/**
 * What a script has to do with script types: a button that makes it one, or which type and version it has, and what can be done when it has been changed.
 * It is a part of the panel for a selected script.
 */
import { computed, ref } from "vue";
import { ChoiceControl } from "@f1/sdk/vue";
import { isSameData, type BlockNode } from "../types/drawing.ts";
import { contentOf, isChangedFrom, latestOf, readVersionName, nameOfVersion, scriptName, settingsOfOwnScript } from "../types/script-types.ts";
import PanelSection from "./PanelSection.vue";
import ScriptTypeForm from "./ScriptTypeForm.vue";
import type { Editor } from "./use-editor.ts";

const { node, editor } = defineProps<{ node: BlockNode; editor: Editor }>();
const { types } = editor;

const version = computed(() => readVersionName(node.type));
const type = computed(() => version.value && types.bySlug.value.get(version.value.slug));
const latest = computed(() => type.value && latestOf(type.value).number);
const isBehind = computed(() => latest.value !== undefined && version.value!.number < latest.value);
const isChanged = computed(() => isChangedFrom(node, types.find));
/** Those that exist, the latest first. One that is gone cannot be chosen again. */
const versions = computed(() => [...(type.value?.versions ?? [])].reverse().map(({ number }) => ({ value: String(number), name: `${number}${number === latest.value ? " (latest)" : ""}` })));
/** Whether the values of this node are others than those that new nodes begin with. */
const hasOwnValues = computed(() => {
  const inputs = contentOf(node, types.find)?.inputs ?? [];
  return inputs.some(({ name, key, startsWith }) => key !== undefined && !isSameData(startsWith, node.values?.[name]));
});
const takesValues = ref(false);

/** What the user is asked about: what the new type is called, or what to do when there is a newer version. */
const asking = ref<"name" | "newer">();
const isBusy = ref(false);
const problem = ref("");
const canEdit = computed(() => editor.canEdit.value && !isBusy.value);
async function run(what: () => Promise<void>) {
  isBusy.value = true;
  problem.value = "";
  try {
    await what();
    asking.value = undefined;
  } catch (error) {
    problem.value = (error as Error).message;
  } finally {
    isBusy.value = false;
  }
}

const makeType = (name: string, category: string) => run(async () => editor.changeType(node.id, await types.create(node, name, category)));
function update(evenIfNewer = false) {
  if (isBehind.value && !evenIfNewer) return void (asking.value = "newer");
  void run(async () => {
    const { slug, number } = version.value!;
    editor.changeType(node.id, await types.addVersion(slug, node, number, { evenIfNewer, takesValues: takesValues.value }));
    takesValues.value = false;
    // What the other nodes have is shown as it is on the server.
    await editor.save();
    if (types.usesOf(slug).some((use) => use.isBehind && !(use.flow === editor.flowId && use.node === node.id))) types.shown.value = slug;
  });
}
function discard() {
  asking.value = undefined;
  editor.changeType(node.id, node.type);
}
const leave = () => editor.changeType(node.id, scriptName, settingsOfOwnScript(contentOf(node, types.find)!));
</script>

<template>
  <PanelSection v-if="version || editor.mayEdit.value" title="Script type">
    <template v-if="version">
      <div class="row">
        <button type="button" class="quiet name" :disabled="!type" title="Its name and category, and where it is used" @click="types.shown.value = version.slug">{{ type?.name ?? version.slug }}</button>
        <label :for="`version-${node.id}`">Version</label>
        <ChoiceControl :id="`version-${node.id}`" class="version" label="Version of the type" :choices="versions" :model-value="String(version.number)" :disabled="!canEdit || isChanged" @update:model-value="(number) => editor.changeType(node.id, nameOfVersion(version!.slug, Number(number)))" />
      </div>
      <p v-if="isChanged"><strong>Changed here.</strong> Other nodes of the type are not affected. Deploy the flow to try it</p>
      <p v-else-if="isBehind">There is a newer version, {{ latest }}</p>
    </template>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>

    <template v-if="editor.mayEdit.value">
      <ScriptTypeForm v-if="asking === 'name'" :value="version ? '' : (node.name ?? '')" :categories="types.categories.value" :is-busy="!canEdit" @done="makeType" @cancel="asking = undefined" />
      <div v-else-if="asking === 'newer'" class="asking" role="group" aria-label="There is a newer version">
        <p>There is a version {{ latest }}, and this node was made from version {{ version?.number }}. What is new in the other one is not here, and nothing is merged.</p>
        <button type="button" :disabled="!canEdit" @click="update(true)">Make version {{ (latest ?? 0) + 1 }} from this node</button>
        <button type="button" :disabled="!canEdit" @click="asking = 'name'">Make a new type of it …</button>
        <button type="button" :disabled="!canEdit" @click="discard">Discard changes</button>
        <button type="button" class="quiet" @click="asking = undefined">Cancel</button>
      </div>
      <template v-else-if="type">
        <label v-if="hasOwnValues" class="takes"><input v-model="takesValues" type="checkbox" :disabled="!canEdit" /> With “Update type”, let new nodes begin with the default values of this one</label>
        <div class="choices">
          <button v-if="isChanged || takesValues" type="button" class="primary" :disabled="!canEdit" title="Makes a new version of the type from this node. You then choose which other nodes get it" @click="update()">Update type</button>
          <button v-if="isChanged" type="button" :disabled="!canEdit" title="Goes back to the version of this node" @click="discard">Discard changes</button>
          <button type="button" :disabled="!canEdit" title="The node keeps its ports and code, and no longer belongs to the type" @click="leave">Make it a script of its own</button>
        </div>
      </template>
      <button v-else-if="!version" type="button" class="make" :disabled="!canEdit" title="The script can then be put in every flow, and be changed in all those places from one of them" @click="asking = 'name'">Make it a type …</button>
    </template>
  </PanelSection>
</template>

<style scoped>
p {
  margin: 0;
}

p {
  font-size: var(--f1-text-normal);
}

.row {
  align-items: center;
  display: grid;
  font-size: var(--f1-text-normal);
  gap: calc(var(--f1-step) * 2);
  /* The list has a lowest width of its own. */
  grid-template-columns: minmax(0, 1fr) auto 9rem;
}

.name {
  color: var(--f1-accent);
  justify-self: start;
  margin-left: calc(var(--f1-step) * -2.5);
  max-width: calc(100% + 0.65rem);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.takes {
  align-items: center;
  display: flex;
  font-size: var(--f1-text-normal);
  gap: calc(var(--f1-step) * 2.5);
}

.choices {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}

.asking {
  border-left: 2px solid var(--f1-warning);
  display: grid;
  gap: calc(var(--f1-step) * 1.5);
  justify-items: start;
  padding-left: calc(var(--f1-step) * 2.5);
}

.make {
  justify-self: start;
}

.problem {
  color: var(--f1-bad);
}
</style>

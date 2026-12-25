<script setup lang="ts">
/** The settings of a block, the default values of its inputs, and its ports. The ports of a script are settings, and it also has instructions and its log. */
import { computed, nextTick, ref } from "vue";
import type { BlockNode } from "../types/drawing.ts";
import { completeSettings, type ScriptPort } from "../types/block-types.ts";
import { isScript } from "../types/script-types.ts";
import DefaultValues from "./DefaultValues.vue";
import NodePorts from "./NodePorts.vue";
import { insertExample } from "./script-help.ts";
import ScriptGuide from "./ScriptGuide.vue";
import ScriptLog from "./ScriptLog.vue";
import ScriptTypePart from "./ScriptTypePart.vue";
import SettingControl from "./SettingControl.vue";
import type { Editor } from "./use-editor.ts";

const { node, editor } = defineProps<{ node: BlockNode; editor: Editor }>();
const type = computed(() => editor.types.find(node.type));
const complete = computed(() => (type.value ? completeSettings(type.value, node.settings) : {}));
const fields = computed(() => Object.entries(type.value?.settings(complete.value) ?? {}));
const hasCode = computed(() => isScript(node.type));
/** An output and an event of a script cannot have the same name, since the code finds both under `outputs`. */
function takenFor(list: string): string[] {
  const other = { outputs: "events", events: "outputs" }[list];
  return other === undefined || !hasCode.value ? [] : ((complete.value[other] ?? []) as readonly ScriptPort[]).map(({ name }) => name);
}
const ports = computed(() => {
  const view = editor.views.value.get(node.id);
  return [...(view?.inputs ?? []), ...(view?.outputs ?? [])];
});

/** Whether the user has been in the code, so that the place of the cursor means something. */
const hasBeenInCode = ref(false);
async function insert(example: string) {
  const box = document.getElementById(`setting-${node.id}-code`) as HTMLTextAreaElement;
  const { code, place } = insertExample(complete.value.code as string, example, hasBeenInCode.value ? box.selectionStart : undefined);
  editor.set(node.id, "code", code);
  await nextTick();
  box.focus();
  box.setSelectionRange(place, place);
}
</script>

<template>
  <p v-if="type?.description" class="hint">{{ type.description }}</p>
  <ScriptTypePart v-if="hasCode" :node="node" :editor="editor" />
  <!-- What differs between scripts with the same code comes before the code. -->
  <DefaultValues v-if="hasCode" :node="node" :ports="ports" :editor="editor" />
  <div v-for="[name, field] in fields" :key="name" class="field" @focusin="name === 'code' && (hasBeenInCode = true)">
    <label :for="`setting-${node.id}-${name}`">{{ field.name ?? name }}</label>
    <small v-if="field.description">{{ field.description }}</small>
    <!-- What the user has written is shown also when it is wrong. -->
    <SettingControl :taken="takenFor(name)" :id="`setting-${node.id}-${name}`" :field="field" :label="field.name ?? name" :model-value="node.settings[name] ?? complete[name]" :disabled="!editor.canEdit.value" @update:model-value="(value) => editor.set(node.id, name, value)" />
  </div>
  <DefaultValues v-if="!hasCode" :node="node" :ports="ports" :editor="editor" />
  <NodePorts v-if="!hasCode" :node="node" :ports="ports" :editor="editor" is-described />
  <ScriptGuide v-if="hasCode && type" :settings="complete" :disabled="!editor.canEdit.value" @insert="insert" />
  <ScriptLog v-if="hasCode && editor.madeObject(node.id)" :key="node.id" :address="`${editor.flowId}/${node.id}:outputs.log`" />
</template>

<style scoped>
.field {
  display: grid;
  gap: 0.2rem;
}

.field label {
  font-size: 0.85rem;
  font-weight: 500;
}

.hint,
small {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0;
}
</style>

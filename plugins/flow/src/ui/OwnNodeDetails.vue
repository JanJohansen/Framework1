<script setup lang="ts">
/** The settings of a node that the flow makes. A script also has instructions and its log. */
import { computed, nextTick, ref } from "vue";
import type { OwnNode } from "../types/drawing.ts";
import { completeSettings, nodeTypeOf } from "../types/node-types.ts";
import { insertExample } from "./script-help.ts";
import ScriptGuide from "./ScriptGuide.vue";
import ScriptLog from "./ScriptLog.vue";
import SettingControl from "./SettingControl.vue";
import type { Editor } from "./use-editor.ts";

const { node, editor } = defineProps<{ node: OwnNode; editor: Editor }>();
const type = computed(() => nodeTypeOf(node.type));
const complete = computed(() => (type.value ? completeSettings(type.value, node.settings) : {}));
const fields = computed(() => Object.entries(type.value?.settings(complete.value) ?? {}));
const isScript = computed(() => node.type === "flow.script@1");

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
  <p v-if="type" class="hint">{{ type.description }}</p>
  <div v-for="[name, field] in fields" :key="name" class="field" @focusin="name === 'code' && (hasBeenInCode = true)">
    <label :for="`setting-${node.id}-${name}`">{{ field.name ?? name }}</label>
    <small v-if="field.description">{{ field.description }}</small>
    <!-- What the user has written is shown also when it is wrong. -->
    <SettingControl :id="`setting-${node.id}-${name}`" :field="field" :label="field.name ?? name" :model-value="node.settings[name] ?? complete[name]" :disabled="!editor.canEdit.value" @update:model-value="(value) => editor.set(node.id, name, value)" />
  </div>
  <ScriptGuide v-if="isScript" :settings="complete" :disabled="!editor.canEdit.value" @insert="insert" />
  <ScriptLog v-if="isScript && editor.madeObject(node.id)" :key="node.id" :address="`${editor.flowId}/${node.id}:outputs.log`" />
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

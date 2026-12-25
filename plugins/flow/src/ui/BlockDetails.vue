<script setup lang="ts">
/**
 * The settings of a block, the default values of its inputs, and its ports. The ports of a script are settings, and it also has instructions and its log. A
 * script can be opened in a large window too, which has the same parts beside each other.
 */
import { computed, nextTick, ref, useTemplateRef } from "vue";
import type { BlockNode } from "../types/drawing.ts";
import { completeSettings, type ScriptPort } from "../types/block-types.ts";
import { isScript } from "../types/script-types.ts";
import DefaultValues from "./DefaultValues.vue";
import DeployButton from "./DeployButton.vue";
import DeployStatus from "./DeployStatus.vue";
import GraphSources from "./GraphSources.vue";
import FlowWindow from "./FlowWindow.vue";
import ScriptCode from "./ScriptCode.vue";
import ScriptGuide from "./ScriptGuide.vue";
import ScriptLog from "./ScriptLog.vue";
import ScriptTypePart from "./ScriptTypePart.vue";
import SettingControl from "./SettingControl.vue";
import ShownPorts from "./ShownPorts.vue";
import type { Editor } from "./use-editor.ts";

const { node, editor } = defineProps<{ node: BlockNode; editor: Editor }>();
const type = computed(() => editor.types.find(node.type));
const complete = computed(() => (type.value ? completeSettings(type.value, node.settings) : {}));
const fields = computed(() => Object.entries(type.value?.settings(complete.value) ?? {}).filter(([name]) => !hasCode.value || name !== "code"));
const hasCode = computed(() => isScript(node.type));
const isGraph = computed(() => node.type === "flow.graph@1");
/** An output and an event of a script cannot have the same name, since the code finds both under `outputs`. */
function takenFor(list: string): string[] {
  const other = { outputs: "events", events: "outputs" }[list];
  return other === undefined || !hasCode.value ? [] : ((complete.value[other] ?? []) as readonly ScriptPort[]).map(({ name }) => name);
}
const ports = computed(() => editor.allPortsOf(node));

const code = useTemplateRef("code");
const problem = computed(() => editor.problemOf(node));

const isLarge = ref(false);
/** Where the parts are in the large window, while it is open. */
const [left, middle, log] = [useTemplateRef("left"), useTemplateRef("middle"), useTemplateRef("log")];
async function openLarge() {
  isLarge.value = true;
  // First the window comes, and then the parts are moved to it.
  await nextTick();
  await nextTick();
  code.value?.focus();
}
async function closeLarge() {
  const hadFocus = code.value?.hasFocus();
  isLarge.value = false;
  await nextTick();
  await nextTick();
  if (hadFocus) code.value?.focus();
}
</script>

<template>
  <p v-if="type?.description" class="hint">{{ type.description }}</p>
  <ScriptTypePart v-if="hasCode" :node="node" :editor="editor" />
  <FlowWindow v-if="isLarge" large :title="editor.views.value.get(node.id)!.title" @close="closeLarge">
    <template v-if="editor.mayEdit.value" #actions><DeployStatus :editor="editor" /><DeployButton :editor="editor" /></template>
    <div class="columns">
      <div ref="left" class="left"></div>
      <div ref="middle" class="middle"></div>
      <div class="right">
        <p v-if="editor.notice.value" class="problem" role="alert">{{ editor.notice.value }}</p>
        <p v-if="problem" class="problem" role="status">{{ problem }}</p>
        <div ref="log"></div>
      </div>
    </div>
  </FlowWindow>
  <!-- The parts of a script are moved to the large window and back, so that the cursor, what can be undone and the lines of the log are kept. -->
  <Teleport :to="left" :disabled="!left">
    <!-- What differs between scripts with the same code comes before the code. -->
    <DefaultValues v-if="hasCode" :node="node" :ports="ports" :editor="editor" />
    <div v-for="[name, field] in fields" :key="name" class="field">
      <label :for="`setting-${node.id}-${name}`">{{ field.name ?? name }}</label>
      <small v-if="field.description">{{ field.description }}</small>
      <!-- What the user has written is shown also when it is wrong. -->
      <SettingControl :taken="takenFor(name)" :id="`setting-${node.id}-${name}`" :field="field" :label="field.name ?? name" :model-value="node.settings[name] ?? complete[name]" :disabled="!editor.canEdit.value" @update:model-value="(value) => editor.set(node.id, name, value)" />
    </div>
  </Teleport>
  <Teleport :to="middle" :disabled="!middle">
    <div v-if="hasCode && type" class="field code">
      <div class="heading">
        <label :for="`setting-${node.id}-code`">Code</label>
        <button v-if="!isLarge && !editor.isNarrow.value" type="button" class="quiet" @click="openLarge">Large window</button>
      </div>
      <div class="box"><ScriptCode :id="`setting-${node.id}-code`" ref="code" label="Code" :settings="complete" :disabled="!editor.canEdit.value" :may-edit="editor.mayEdit.value" :when-checked="(mistakes) => editor.setMistakes(node.id, mistakes)" @change="(changed) => editor.set(node.id, 'code', changed)" /></div>
    </div>
  </Teleport>
  <GraphSources v-if="isGraph" :node="node" :editor="editor" />
  <DefaultValues v-if="!hasCode && !isGraph" :node="node" :ports="ports" :editor="editor" />
  <ShownPorts v-if="!hasCode" :node="node" :editor="editor" is-described />
  <!-- The ports of a script are among its settings already, so this is only for whoever wants to hide some. -->
  <details v-else class="shown-ports">
    <summary>Shown ports</summary>
    <ShownPorts :node="node" :editor="editor" />
  </details>
  <Teleport :to="left" :disabled="!left"><ScriptGuide v-if="hasCode && type" :settings="complete" :disabled="!editor.canEdit.value" @insert="(example) => code!.insert(example)" /></Teleport>
  <Teleport :to="log" :disabled="!log">
    <ScriptLog v-if="hasCode && editor.madeObject(node.id)" :key="node.id" :address="`${editor.flowId}/${node.id}:outputs.log`" />
    <p v-else-if="isLarge" class="hint">The log is here when the flow has been deployed.</p>
  </Teleport>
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

.shown-ports summary {
  cursor: pointer;
  font-size: 0.85rem;
  font-weight: 500;
}

.heading {
  align-items: center;
  display: flex;
  justify-content: space-between;
}

.heading button {
  color: var(--f1-accent);
}

.box {
  height: 20rem;
  min-height: 8rem;
  overflow: hidden;
  resize: vertical;
}

.hint,
small {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0;
}

.problem {
  color: var(--f1-bad);
  margin: 0;
  overflow-wrap: anywhere;
}

.columns {
  display: grid;
  gap: 1.25rem;
  grid-template-columns: 19rem minmax(0, 2fr) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  min-height: 0;
}

.left,
.right {
  align-content: start;
  display: grid;
  gap: 0.75rem;
  grid-template-columns: minmax(0, 1fr);
  overflow: auto;
}

.right {
  --log-height: none;
}

.middle {
  min-height: 0;
}

.middle .code {
  grid-template-rows: auto minmax(0, 1fr);
  height: 100%;
}

/* The user may have changed the height in the panel, and gets that back there. */
.middle .box {
  height: auto !important;
  min-height: 0;
  resize: none;
}

@media (max-width: 1100px) {
  .columns {
    grid-template-columns: 17rem minmax(0, 1fr);
    grid-template-rows: minmax(0, 2fr) minmax(0, 1fr);
  }

  .left {
    grid-row: 1 / 3;
  }
}

@media (max-width: 700px) {
  .columns {
    display: block;
    overflow: auto;
  }

  .middle {
    height: 20rem;
  }
}
</style>

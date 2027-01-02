<script setup lang="ts">
/**
 * What only a block has in the panel: its settings and the default values of its inputs. The ports of a script are settings, and it also has its code,
 * instructions, and its log in a tab of its own. A script can be opened in a large window too, which has the same parts beside each other.
 */
import { computed, nextTick, useTemplateRef } from "vue";
import type { BlockNode } from "../types/flow-graph.ts";
import { completeSettings, type ScriptPort } from "../types/block-types.ts";
import { isScript, readVersionName } from "../types/script-types.ts";
import DefaultValues from "./DefaultValues.vue";
import DeployButton from "./DeployButton.vue";
import DeployStatus from "./DeployStatus.vue";
import GraphSources from "./GraphSources.vue";
import FlowWindow from "./FlowWindow.vue";
import PanelSection from "./PanelSection.vue";
import ScriptCode from "./ScriptCode.vue";
import ScriptSubscriptions from "./ScriptSubscriptions.vue";
import ScriptGuide from "./ScriptGuide.vue";
import ScriptLog from "./ScriptLog.vue";
import ScriptNotes from "./ScriptNotes.vue";
import ScriptTypePart from "./ScriptTypePart.vue";
import SettingControl from "./SettingControl.vue";
import type { Editor } from "./use-editor.ts";

const { node, editor } = defineProps<{ node: BlockNode; editor: Editor; /** Which tab of the panel is open. This is on the page also when it is another one. */ tab: string | undefined }>();
const type = computed(() => editor.types.find(node.type));
const complete = computed(() => (type.value ? completeSettings(type.value, node.settings) : {}));
const fields = computed(() => Object.entries(type.value?.settings(complete.value) ?? {}).filter(([name]) => !hasCode.value || name !== "code"));
const hasCode = computed(() => isScript(node.type));
/** What the script is called among the types, when it is of one. */
const slug = computed(() => readVersionName(node.type)?.slug);
const scriptType = computed(() => slug.value && editor.types.bySlug.value.get(slug.value));
const isGraph = computed(() => node.type === "flow.graph@1");
/** An output and an event of a script cannot have the same name, since the code finds both under `outputs`. */
function takenFor(list: string): string[] {
  const other = { outputs: "events", events: "outputs" }[list];
  return other === undefined || !hasCode.value ? [] : ((complete.value[other] ?? []) as readonly ScriptPort[]).map(({ name }) => name);
}
const ports = computed(() => editor.allPortsOf(node));

const code = useTemplateRef("code");
const problem = computed(() => editor.problemOf(node));

/** The address says it too, so it is known outside the panel. */
const isLarge = defineModel<boolean>("large", { required: true });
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
  <div v-show="tab === 'settings' || tab === 'script'" class="part" role="tabpanel" :aria-label="hasCode ? 'Script' : 'Settings'">
    <p v-if="type?.description && !hasCode" class="hint">{{ type.description }}</p>
    <ScriptTypePart v-if="hasCode" :node="node" :editor="editor" />
    <ScriptSubscriptions v-if="hasCode && editor.madeObject(node.id)" :key="node.id" :address="`${editor.flowId}/${node.id}:outputs._subscriptions.value`" />
    <p v-if="isLarge" class="hint">The rest is in the large window.</p>
    <!-- The parts of a script are moved to the large window and back, so that the cursor, what can be undone and the lines of the log are kept. -->
    <Teleport :to="left" :disabled="!left">
      <PanelSection v-if="scriptType && slug && (scriptType.notes || editor.mayEdit.value)" title="Notes">
        <ScriptNotes :key="slug" :slug="slug" :type="scriptType" :types="editor.types" :may-edit="editor.mayEdit.value" />
      </PanelSection>
      <!-- What differs between scripts with the same code comes before the code. -->
      <DefaultValues v-if="hasCode" :node="node" :ports="ports" :editor="editor" />
      <component :is="hasCode ? PanelSection : 'div'" v-if="fields.length > 0" :title="hasCode ? 'Ports' : undefined" :class="{ 'card plain': !hasCode }">
        <div class="fields">
          <div v-for="[name, field] in fields" :key="name" class="field" :class="field.width">
            <label :for="`setting-${node.id}-${name}`">{{ field.name ?? name }}</label>
            <!-- What the user has written is shown also when it is wrong. -->
            <SettingControl :taken="takenFor(name)" :id="`setting-${node.id}-${name}`" :field="field" :label="field.name ?? name" :model-value="node.settings[name] ?? complete[name]" :disabled="!editor.canEdit.value" @update:model-value="(value) => editor.set(node.id, name, value)" />
            <small v-if="field.description">{{ field.description }}</small>
          </div>
        </div>
      </component>
    </Teleport>
    <Teleport :to="middle" :disabled="!middle">
      <PanelSection v-if="hasCode && type" title="Code" class="code" flat>
        <template v-if="!isLarge && !editor.isNarrow.value" #actions><button type="button" @click="openLarge">Large window</button></template>
        <div class="box"><ScriptCode :id="`setting-${node.id}-code`" ref="code" label="Code" :settings="complete" :disabled="!editor.canEdit.value" :may-edit="editor.mayEdit.value" :when-checked="(mistakes) => editor.setMistakes(node.id, mistakes)" @change="(changed) => editor.set(node.id, 'code', changed)" /></div>
      </PanelSection>
    </Teleport>
    <GraphSources v-if="isGraph" :node="node" :editor="editor" />
    <DefaultValues v-if="!hasCode && !isGraph" :node="node" :ports="ports" :editor="editor" />
    <Teleport :to="left" :disabled="!left"><ScriptGuide v-if="hasCode && type" :settings="complete" :disabled="!editor.canEdit.value" @insert="(example) => code!.insert(example)" /></Teleport>
  </div>
  <div v-if="hasCode" v-show="tab === 'log'" class="part" role="tabpanel" aria-label="Log">
    <Teleport :to="log" :disabled="!log">
      <ScriptLog v-if="editor.madeObject(node.id)" :key="node.id" :address="`${editor.flowId}/${node.id}:outputs.log`" />
      <p v-else class="hint">The log is here when the flow has been deployed.</p>
    </Teleport>
  </div>
  <FlowWindow v-if="isLarge" large :title="editor.views.value.get(node.id)!.title" @close="closeLarge">
    <template v-if="editor.mayEdit.value" #actions><DeployStatus :editor="editor" /><DeployButton :editor="editor" /></template>
    <div class="columns">
      <div ref="left" class="left"></div>
      <div ref="middle" class="middle"></div>
      <div class="right">
        <p v-if="editor.notice.value" class="problem" role="alert">{{ editor.notice.value }}</p>
        <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
        <div ref="log"></div>
      </div>
    </div>
  </FlowWindow>
</template>

<style scoped>
.part {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
}

.plain {
  padding: calc(var(--f1-step) * 3);
}

.fields {
  display: grid;
  gap: calc(var(--f1-step) * 3) calc(var(--f1-step) * 2.5);
  grid-template-columns: repeat(6, minmax(0, 1fr));
}

.field {
  align-content: start;
  display: grid;
  gap: var(--f1-step);
  grid-column: 1 / -1;
  grid-template-columns: minmax(0, 1fr);
}

.half {
  grid-column: span 3;
}

.third {
  grid-column: span 2;
}

/* A short field with a description has a row of its own, with the description beside it. */
.third:has(> small) {
  align-items: center;
  column-gap: calc(var(--f1-step) * 2.5);
  grid-column: 1 / -1;
  grid-template-columns: calc((100% - 1.2rem) / 3) minmax(0, 1fr);
}

.third:has(> small) > label {
  grid-column: 1 / -1;
}

.field > label {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: 550;
}

/* A switch is beside its name. */
.field:has(> [role="switch"]) {
  align-items: center;
  grid-template-columns: minmax(0, 1fr) auto;
}

.field:has(> [role="switch"]) > small {
  grid-column: 1 / -1;
}

/* The controls would otherwise be as wide as what is in them. */
.field > :is(input, select) {
  width: 100%;
}

.box {
  border-radius: 0 0 var(--f1-card-radius) var(--f1-card-radius);
  height: 20rem;
  min-height: 8rem;
  overflow: hidden;
  resize: vertical;
}

.hint,
small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  margin: 0;
}

.problem {
  color: var(--f1-bad);
  margin: 0;
  overflow-wrap: anywhere;
}

.columns {
  display: grid;
  gap: calc(var(--f1-step) * 5);
  grid-template-columns: 19rem minmax(0, 2fr) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  min-height: 0;
}

.left,
.right {
  align-content: start;
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  overflow: auto;
}

.right {
  --log-height: none;
}

.middle {
  min-height: 0;
}

.middle > .code {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100%;
}

/* The user may have changed the height in the panel, and gets that back there. */
.middle .box {
  height: 100% !important;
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

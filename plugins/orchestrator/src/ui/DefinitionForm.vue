<script setup lang="ts">
/** The form of an agent definition, or of a new one. */
import { computed, ref, watch } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { tellEditing, useF1, useViewPath } from "@f1/sdk/vue";
import { textToSpeechType } from "@f1/speech-sdk";
import { modes, type Mode } from "@f1/orchestrator-sdk";
import ModelsField from "./ModelsField.vue";
import ToolsAccess from "./ToolsAccess.vue";
import ToolsField from "./ToolsField.vue";
import { useAction } from "./use-action.ts";
import { keyOf, useAgents, type ShownDefinition } from "./use-agents.ts";
import { useToolsAccess } from "./use-tools-access.ts";
import { usualHarness } from "./usual-harness.ts";

/** `definition` is missing for a new one. */
const { definition } = defineProps<{ definition?: ShownDefinition }>();
const f1 = useF1();
const changePath = useViewPath();
const { agents } = useAgents();
const harnesses = f1.subscribe({ type: "harness-type@1", online: true });
const speaking = f1.subscribe({ type: textToSpeechType }, ["name"]) as unknown as Subscription<Record<string, LiveObject> | undefined>;
/** One that has been removed is still what is chosen, until another is. */
const isVoiceGone = computed(() => given.value.textToSpeech !== "" && !speaking.data?.[given.value.textToSpeech]);
const { isBusy, problem, run } = useAction();

const empty = () => ({ name: "", role: "", canDo: "", instructions: "", harness: usualHarness(harnesses.data), models: [] as readonly string[], mode: "Accept edits" as Mode, textToSpeech: "", tools: [] as readonly string[] });
const savedNow = () => {
  if (!definition) return empty();
  const { name, role, canDo, instructions, harness, models, mode, textToSpeech = "", tools = [] } = definition;
  return { name, role, canDo, instructions, harness, models, mode, textToSpeech, tools };
};
const given = ref(savedNow());
/** What the form had when it was opened or last saved. */
const before = ref(JSON.stringify(given.value));
const isChanged = computed(() => JSON.stringify(given.value) !== before.value);
function begin() {
  given.value = savedNow();
  before.value = JSON.stringify(given.value);
}
// When somebody else saves it. What is being written here is not thrown away.
watch(() => definition, () => {
  if (!isChanged.value) begin();
});
tellEditing(() => isChanged.value);

const users = computed(() => agents.value.filter((agent) => agent.definition === definition?.id).map(({ name }) => name));
async function save() {
  const wanted = { ...given.value, models: [...given.value.models], tools: [...given.value.tools] };
  await run(async () => {
    if (definition) await f1.call(`${definition.id}:calls.save`, wanted);
    else changePath(`configuration/${keyOf((await f1.call("orchestrator/definitions:calls.create", wanted)) as string)}`);
    before.value = JSON.stringify(given.value);
  });
}
const access = definition && useToolsAccess(definition.id);
const remove = () => run(async () => {
  await f1.call(`${definition!.id}:calls.remove`);
  await access!.withdraw();
  changePath("configuration");
});
</script>

<template>
  <section class="card form" :aria-label="definition?.name ?? 'New definition'">
    <h2 class="card-heading"><slot name="before" />{{ definition?.name ?? "New definition" }}</h2>
    <form @submit.prevent="save">
      <label>Name<input v-model="given.name" required maxlength="200" placeholder="Developer" /></label>
      <label>Role<input v-model="given.role" maxlength="200" placeholder="a careful software developer" /><small>It is told “You are Developer 1, …”</small></label>
      <label>Capabilities<textarea v-model="given.canDo" rows="2" maxlength="1000" placeholder="Writes and changes TypeScript. Give me one task at a time, with what it must fulfil." /><small>Its colleagues are told this</small></label>
      <label>Instructions<textarea v-model="given.instructions" rows="8" maxlength="20000" /><small>It is always told this, before its task</small></label>
      <label>Harness<select v-model="given.harness"><option v-for="(each, id) in harnesses.data" :key="id" :value="String(id).split('/')[0]">{{ each.name }}</option></select></label>
      <ModelsField :models="given.models" :harness="given.harness" @change="(models) => (given.models = models)" />
      <label>Permission mode<select v-model="given.mode"><option v-for="{ value } in modes" :key="value">{{ value }}</option></select><small>{{ modes.find(({ value }) => value === given.mode)?.description }}</small></label>
      <ToolsField :chosen="given.tools" @change="(tools) => (given.tools = tools)" />
      <ToolsAccess v-if="definition?.tools?.length" :definition="definition.id" />
      <label>Text to speech<select v-model="given.textToSpeech" class="text-to-speech"><option value="">The default</option><option v-if="isVoiceGone" :value="given.textToSpeech">Missing voice</option><option v-for="(each, id) in speaking.data" :key="id" :value="String(id)">{{ each.name ?? id }}</option></select><small>It reads the answers aloud, in every browser where that is turned on. New ones and the default are on the page Speech</small></label>
      <p v-if="users.length" class="note">Used by {{ users.join(", ") }}. New instructions hold from their next session.</p>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <div class="buttons">
        <button class="primary" :disabled="isBusy || !isChanged">{{ definition ? "Save" : "Create definition" }}</button>
        <button v-if="definition" type="button" class="danger" :disabled="isBusy || users.length > 0" :title="users.length ? 'Remove the agents that use it first' : ''" @click="remove">Remove</button>
      </div>
    </form>
  </section>
</template>

<style scoped src="./form.css"></style>

<script setup lang="ts">
/** A voice that is saved: what is known of it, which can be corrected, and a place to try it. Give it a `key`, since it is made for one voice. */
import { computed, ref, watch } from "vue";
import { tellEditing, useF1 } from "@f1/sdk/vue";
import AskFirst from "./AskFirst.vue";
import TryVoice from "./TryVoice.vue";
import type { ShownModel, ShownVoice } from "./use-speech.ts";
import { problemOf } from "./use-studio.ts";
import VoiceFields, { type VoiceText } from "./VoiceFields.vue";

const { voice, canChange } = defineProps<{ voice: ShownVoice; models: readonly ShownModel[]; canChange: boolean }>();
const emit = defineEmits<{ removed: [] }>();
const f1 = useF1();
const mayChange = computed(() => canChange && !voice.isElsewhere);

const saved = computed<VoiceText>(() => ({ name: voice.name, text: voice.text, language: voice.language, usesCleaned: voice.usesCleaned, isNormalized: voice.isNormalized }));
const facts = ref<VoiceText>(saved.value);
const textOf = (given: VoiceText) => JSON.stringify([given.name, given.text, given.language, given.usesCleaned, given.isNormalized]);
const isChanged = computed(() => textOf(facts.value) !== textOf(saved.value));
// Somebody else can change it, which is shown unless something is being written here.
watch(saved, (now, before) => textOf(facts.value) === textOf(before) && (facts.value = now));
tellEditing(() => isChanged.value);

const problem = ref<string>();
const isRemoving = ref(false);
async function save() {
  problem.value = undefined;
  try {
    await f1.call(`${voice.id}:calls.change`, { ...facts.value });
  } catch (error) {
    problem.value = problemOf(error);
  }
}
async function remove() {
  await f1.call(`${voice.id}:calls.remove`);
  emit("removed");
}
</script>

<template>
  <div class="details">
    <section class="card" :aria-label="voice.name">
      <header>
        <h2>{{ voice.name }}</h2>
        <small>{{ voice.seconds }} s</small>
      </header>
      <p v-if="voice.isElsewhere" class="quiet-text">This voice belongs to the computer that runs the models, and is changed there.</p>
      <VoiceFields v-model="facts" :source="{ voice: voice.id }" :has-cleaned="voice.hasCleaned" :can-change="mayChange" />
      <p v-if="problem" role="alert">{{ problem }}</p>
      <div v-if="mayChange" class="buttons">
        <button type="button" class="primary" :disabled="!isChanged || !facts.name.trim() || !facts.text.trim()" @click="save">Save changes</button>
        <button v-if="isChanged" type="button" @click="facts = saved">Undo changes</button>
        <button type="button" class="danger" @click="isRemoving = true">Remove …</button>
      </div>
    </section>
    <TryVoice :models="models" :language="voice.language" :given="{ voice: voice.id }" />
    <AskFirst v-if="isRemoving" :title="`Remove ${voice.name}?`" action="Remove" is-danger :carry-out="remove" @close="isRemoving = false">
      <p>Its recordings are removed too, and there is no copy of them. Snippets and flows that use it can then not speak until they get another voice.</p>
    </AskFirst>
  </div>
</template>

<style scoped>
.details,
section {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
}

section {
  padding: calc(var(--f1-step) * 4);
}

header {
  align-items: baseline;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  justify-content: space-between;
}

h2,
p {
  margin: 0;
}

.quiet-text,
small {
  color: var(--f1-quiet);
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}

.danger {
  margin-left: auto;
}
</style>

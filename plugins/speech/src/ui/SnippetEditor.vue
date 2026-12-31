<script setup lang="ts">
/** A snippet, which is a text with how it is said. It can be heard as it is written, before it is saved. Give it a `key`, since it is made for one snippet, or a new one. */
import { computed, ref, watch } from "vue";
import { tellEditing, useF1 } from "@f1/sdk/vue";
import type { Manner } from "../types/index.ts";
import AskFirst from "./AskFirst.vue";
import LabelledField from "./LabelledField.vue";
import MannerFields from "./MannerFields.vue";
import PlayButton from "./PlayButton.vue";
import { isUsable, type ShownModel, type ShownSnippet, type ShownVoice } from "./use-speech.ts";
import { problemOf, useStudio } from "./use-studio.ts";

type Content = Required<Manner> & { name: string; text: string };
const { snippet, models, canChange } = defineProps<{ /** Left out for a new one. */ snippet?: ShownSnippet; models: readonly ShownModel[]; voices: readonly ShownVoice[]; canChange: boolean }>();
const emit = defineEmits<{ made: [snippet: string]; removed: [] }>();
const f1 = useF1();
const studio = useStudio();

const saved = computed<Content>(() => {
  if (snippet) return { name: snippet.name, text: snippet.text, model: snippet.model, voice: snippet.voice, style: snippet.style, language: snippet.language };
  const speaking = models.filter(({ task }) => task === "speak");
  return { name: "", text: "", model: (speaking.find(isUsable) ?? speaking[0])?.id ?? "voxcpm", voice: "", style: "", language: "en" };
});
const content = ref<Content>(saved.value);
const textOf = ({ name, text, model, voice, style, language }: Content) => JSON.stringify([name, text, model, voice, style, language]);
const isChanged = computed(() => textOf(content.value) !== textOf(saved.value));
// Somebody else can change it, which is shown unless something is being written here.
watch(saved, (now, before) => textOf(content.value) === textOf(before) && (content.value = now));
const change = (changes: Partial<Content>) => (content.value = { ...content.value, ...changes });
const valueOf = (event: Event) => (event.target as HTMLInputElement).value;

const problem = ref<string>();
const isSaving = ref(false);
const isRemoving = ref(false);
const isMade = ref(false);
tellEditing(() => isChanged.value && !isMade.value);
const canSave = computed(() => isChanged.value && !isSaving.value && content.value.name.trim() !== "" && content.value.text.trim() !== "");
async function save() {
  isSaving.value = true;
  problem.value = undefined;
  try {
    // What is empty is sent too, since it otherwise stays as it was.
    if (snippet) await f1.call(`${snippet.id}:calls.change`, { ...content.value });
    else {
      const made = await studio.makeSnippet(content.value);
      isMade.value = true;
      emit("made", made);
    }
  } catch (error) {
    problem.value = problemOf(error);
  }
  isSaving.value = false;
}
async function remove() {
  await f1.call(`${snippet!.id}:calls.remove`);
  emit("removed");
}
</script>

<template>
  <section class="card" :aria-label="snippet?.name ?? 'New snippet'">
    <h2>{{ snippet?.name ?? "New snippet" }}</h2>
    <p v-if="snippet?.problem" role="alert">{{ snippet.problem }}</p>
    <LabelledField label="Name">
      <template #default="{ id }"><input :id="id" class="name" maxlength="80" :value="content.name" :disabled="!canChange" placeholder="Such as Washing machine done" @input="change({ name: valueOf($event) })" /></template>
    </LabelledField>
    <LabelledField label="What is said">
      <template #default="{ id }"><textarea :id="id" class="said" rows="3" :value="content.text" :disabled="!canChange" @input="change({ text: valueOf($event) })" /></template>
    </LabelledField>
    <MannerFields :manner="content" :models="models" :voices="voices" :disabled="!canChange" @change="change" />
    <p v-if="problem" role="alert">{{ problem }}</p>
    <div class="buttons">
      <PlayButton label="Hear it" :model="content.model" :disabled="!content.text.trim()" :make="() => studio.speak({ text: content.text, model: content.model, voice: content.voice, style: content.style, language: content.language })" @problem="(now) => (problem = now)" />
      <button v-if="canChange" type="button" class="primary" :disabled="!canSave" @click="save">{{ snippet ? "Save changes" : "Save snippet" }}</button>
      <button v-if="snippet && canChange" type="button" class="danger" @click="isRemoving = true">Remove …</button>
    </div>
    <AskFirst v-if="isRemoving" :title="`Remove ${snippet!.name}?`" action="Remove" is-danger :carry-out="remove" @close="isRemoving = false">
      <p>Flows that say it then have nothing to say.</p>
    </AskFirst>
  </section>
</template>

<style scoped>
section {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 4);
}

h2,
p {
  margin: 0;
}

input,
textarea {
  width: 100%;
}

textarea {
  resize: vertical;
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

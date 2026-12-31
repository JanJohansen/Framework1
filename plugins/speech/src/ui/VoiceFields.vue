<script setup lang="ts">
/** What is written about a voice, and which of its recordings is used. The same for one that is new and one that is saved. */
import { ref } from "vue";
import { languages } from "../types/catalog.ts";
import LabelledField from "./LabelledField.vue";
import PlayButton from "./PlayButton.vue";
import { useStudio, type RecordingSource } from "./use-studio.ts";

export interface VoiceText {
  name: string;
  text: string;
  language: string;
  usesCleaned: boolean;
  isNormalized: boolean;
}
const facts = defineModel<VoiceText>({ required: true });
const { hasCleaned, source } = defineProps<{ source: RecordingSource; hasCleaned: boolean; /** Whether an administrator looks at a voice that belongs here. */ canChange: boolean }>();
const studio = useStudio();
const problem = ref<string>();
const change = (changes: Partial<VoiceText>) => (facts.value = { ...facts.value, ...changes });
const valueOf = (event: Event) => (event.target as HTMLInputElement).value;
</script>

<template>
  <div class="fields">
    <div class="two">
      <LabelledField label="Name">
        <template #default="{ id }"><input :id="id" class="name" maxlength="80" :value="facts.name" :disabled="!canChange" placeholder="Such as Anna" @input="change({ name: valueOf($event) })" /></template>
      </LabelledField>
      <LabelledField label="Language of the recording">
        <template #default="{ id }">
          <select :id="id" :value="facts.language" :disabled="!canChange" @change="change({ language: valueOf($event) })"><option v-for="{ value, name } in languages" :key="value" :value="value">{{ name }}</option></select>
        </template>
      </LabelledField>
    </div>
    <LabelledField label="Exactly what is said in the recording" help="The voice becomes better when every word is right">
      <template #default="{ id }"><textarea :id="id" class="said" rows="3" :value="facts.text" :disabled="!canChange" @input="change({ text: valueOf($event) })" /></template>
    </LabelledField>
    <fieldset>
      <legend>Which recording is used</legend>
      <div v-if="hasCleaned" class="choice">
        <label><input type="radio" :checked="facts.usesCleaned" :disabled="!canChange" @change="change({ usesCleaned: true })" /> Without noise</label>
        <PlayButton v-if="canChange" label="Play without noise" :make="() => studio.soundOf(source, { cleaned: true, normalized: facts.isNormalized })" @problem="(now) => (problem = now)" />
      </div>
      <div class="choice">
        <label><input type="radio" :checked="!facts.usesCleaned" :disabled="!canChange" @change="change({ usesCleaned: false })" /> As it was recorded</label>
        <PlayButton v-if="canChange" label="Play the original" :make="() => studio.soundOf(source, { cleaned: false, normalized: facts.isNormalized })" @problem="(now) => (problem = now)" />
      </div>
      <div class="choice">
        <label title="So that the voice is neither too quiet nor too loud. You hear it when you play a recording above"><input type="checkbox" class="normalized" :checked="facts.isNormalized" :disabled="!canChange" @change="change({ isNormalized: ($event.target as HTMLInputElement).checked })" /> Normalize the volume</label>
      </div>
    </fieldset>
    <p v-if="problem" role="alert">{{ problem }}</p>
  </div>
</template>

<style scoped>
.fields,
.two {
  display: grid;
  gap: calc(var(--f1-step) * 3);
}

.fields {
  grid-template-columns: minmax(0, 1fr);
}

.two {
  grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr));
}

input:not([type="radio"], [type="checkbox"]),
select,
textarea {
  width: 100%;
}

textarea {
  resize: vertical;
}

fieldset {
  border: none;
  display: grid;
  gap: calc(var(--f1-step) * 1.5);
  margin: 0;
  padding: 0;
}

legend {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  padding: 0;
}

.choice {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
  justify-content: space-between;
}

.choice label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
}

p {
  margin: 0;
}
</style>

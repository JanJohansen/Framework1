<script setup lang="ts">
/** Hears how something sounds with a voice, before and after it is saved. */
import { computed, ref } from "vue";
import type { Manner } from "../types/index.ts";
import LabelledField from "./LabelledField.vue";
import MannerFields from "./MannerFields.vue";
import PlayButton from "./PlayButton.vue";
import { isUsable, type ShownModel } from "./use-speech.ts";
import { useStudio } from "./use-studio.ts";

const { models, language, given } = defineProps<{
  models: readonly ShownModel[];
  /** That of the recording, which is what one begins with. */
  language: string;
  /** Which voice it is: one that is saved, or a recording with its text. */
  given: { voice: string } | { recording: string; recordingText: string; cleaned: boolean; normalized: boolean };
}>();
const studio = useStudio();
const texts: Record<string, string> = { en: "Hello. This is how I sound when I say something new.", da: "Hej. Sådan lyder jeg, når jeg siger noget nyt." };
const chosen = ref<Partial<Manner>>({});
const written = ref<string>();
const problem = ref<string>();
const manner = computed<Manner>(() => {
  const speaking = models.filter(({ task }) => task === "speak");
  return { model: (speaking.find(isUsable) ?? speaking[0])?.id ?? "voxcpm", language, ...chosen.value };
});
const text = computed({ get: () => written.value ?? texts[manner.value.language!] ?? texts.en!, set: (now) => (written.value = now) });
</script>

<template>
  <section class="card try" aria-label="Try it">
    <h2>Try it</h2>
    <LabelledField label="What it says">
      <template #default="{ id }"><textarea :id="id" v-model="text" rows="2" /></template>
    </LabelledField>
    <MannerFields :manner="manner" :models="models" :voices="[]" hides-voice @change="(changes) => (chosen = { ...chosen, ...changes })" />
    <p v-if="problem" role="alert">{{ problem }}</p>
    <div><PlayButton label="Hear it" :model="manner.model" :disabled="!text.trim()" :make="() => studio.speak({ ...manner, ...given, text })" @problem="(now) => (problem = now)" /></div>
  </section>
</template>

<style scoped>
.try {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 4);
}

h2,
p {
  margin: 0;
}

textarea {
  resize: vertical;
  width: 100%;
}
</style>

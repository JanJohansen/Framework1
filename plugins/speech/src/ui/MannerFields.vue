<script setup lang="ts">
/** How something is said: the model, the voice, the language, and the style for a model that follows one. */
import { computed } from "vue";
import { languages } from "../types/catalog.ts";
import type { Manner } from "../types/index.ts";
import LabelledField from "./LabelledField.vue";
import { isUsable, type ShownModel, type ShownVoice } from "./use-speech.ts";

const { manner, models, voices, hidesVoice } = defineProps<{ manner: Manner; models: readonly ShownModel[]; voices: readonly ShownVoice[]; hidesVoice?: boolean; disabled?: boolean }>();
const emit = defineEmits<{ change: [changes: Partial<Manner>] }>();

const speaking = computed(() => models.filter(({ task }) => task === "speak"));
const model = computed(() => speaking.value.find(({ id }) => id === manner.model));
const known = computed(() => languages.filter(({ value }) => !model.value?.onlyLanguages || model.value.onlyLanguages.includes(value)));
/** One that has been removed is still what is chosen, until another is. */
const isGone = computed(() => Boolean(manner.voice) && !voices.some(({ id }) => id === manner.voice));
const valueOf = (event: Event) => (event.target as HTMLSelectElement | HTMLInputElement).value;

function chooseModel(id: string) {
  const { onlyLanguages } = speaking.value.find((each) => each.id === id) ?? {};
  // Otherwise it would refuse to speak.
  emit("change", { model: id, ...(onlyLanguages && !onlyLanguages.includes(manner.language ?? "en") && { language: onlyLanguages[0] }) });
}
</script>

<template>
  <div class="manner">
    <LabelledField label="Model" :help="model?.hint">
      <template #default="{ id }">
        <select :id="id" class="model" :value="manner.model" :disabled="disabled" @change="chooseModel(valueOf($event))">
          <option v-for="each in speaking" :key="each.id" :value="each.id">{{ each.title }}{{ isUsable(each) ? "" : " (not installed)" }}</option>
        </select>
      </template>
    </LabelledField>
    <LabelledField v-if="!hidesVoice" label="Voice">
      <template #default="{ id }">
        <select :id="id" class="voice" :value="manner.voice ?? ''" :disabled="disabled" @change="emit('change', { voice: valueOf($event) })">
          <option value="">The model’s own</option>
          <option v-if="isGone" :value="manner.voice">A voice that is gone</option>
          <option v-for="voice in voices" :key="voice.id" :value="voice.id">{{ voice.name }}</option>
        </select>
      </template>
    </LabelledField>
    <LabelledField label="Language">
      <template #default="{ id }">
        <select :id="id" class="language" :value="manner.language ?? 'en'" :disabled="disabled" @change="emit('change', { language: valueOf($event) })">
          <option v-for="language in known" :key="language.value" :value="language.value">{{ language.name }}</option>
        </select>
      </template>
    </LabelledField>
    <LabelledField v-if="model?.takesStyle" label="Style">
      <template #default="{ id }">
        <input :id="id" class="style" :value="manner.style ?? ''" :disabled="disabled" placeholder="Such as cheerful" @change="emit('change', { style: valueOf($event) })" />
      </template>
    </LabelledField>
  </div>
</template>

<style scoped>
.manner {
  align-items: start;
  display: grid;
  gap: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3);
  grid-template-columns: repeat(auto-fill, minmax(min(11rem, 100%), 1fr));
}

select,
input {
  width: 100%;
}
</style>

<script setup lang="ts">
/** Makes a voice: a recording from the microphone or a file, then what the models found out about it, which can be corrected, tried and saved. */
import { computed, onBeforeUnmount, ref, shallowRef } from "vue";
import { joinedPieces, loudnessOf, openMicrophone, readSoundFile, recordedRate, type Microphone, type RecordedSound } from "@f1/audio-sdk";
import { sizeText } from "@f1/sdk";
import { Icon, ProgressText, tellEditing } from "@f1/sdk/vue";
import { languages } from "../types/catalog.ts";
import type { PreparedRecording } from "../types/index.ts";
import { microphonePath } from "./drawings.ts";
import LabelledField from "./LabelledField.vue";
import TryVoice from "./TryVoice.vue";
import type { ShownModel } from "./use-speech.ts";
import { problemOf, useStudio } from "./use-studio.ts";
import VoiceFields, { type VoiceText } from "./VoiceFields.vue";

defineProps<{ models: readonly ShownModel[] }>();
const emit = defineEmits<{ made: [voice: string] }>();
const studio = useStudio();

/** In seconds. It stops by itself after that, since a voice cannot be made of more. */
const longest = 30;
/** What is good to read aloud: about ten seconds, with many different sounds. */
const examples: Record<string, string> = {
  en: "This morning I walked along the harbour with a cup of coffee, and watched the fishing boats come home. The wind was sharp, but the sun was already warm. What a wonderful way to begin the day!",
  da: "I morges gik jeg en tur langs havnen med en kop kaffe og så fiskerbådene komme hjem. Blæsten var skarp, men solen varmede allerede. Sikke en dejlig måde at begynde dagen på!",
};

const facts = ref<VoiceText>({ name: "", text: "", language: "en", usesCleaned: true, isNormalized: true });
const microphone = shallowRef<Microphone>();
const isOpening = ref(false);
const seconds = ref(0);
const loudness = ref(0);
let pieces: Uint8Array[] = [];
const step = ref<"record" | "prepare" | "correct">("record");
const recording = ref<string>();
const prepared = shallowRef<PreparedRecording>();
const problem = ref<string>();
const isSaving = ref(false);
const canSave = computed(() => facts.value.name.trim() !== "" && facts.value.text.trim() !== "" && !isSaving.value);
tellEditing(() => microphone.value !== undefined || step.value !== "record");

let isGone = false;
onBeforeUnmount(() => {
  isGone = true;
  void microphone.value?.stop();
});

async function begin() {
  problem.value = undefined;
  pieces = [];
  seconds.value = loudness.value = 0;
  isOpening.value = true;
  try {
    const opened = await openMicrophone({
      isUnchanged: true,
      onSound(data) {
        pieces.push(data);
        seconds.value += data.length / 2 / recordedRate;
        loudness.value = loudnessOf(data);
        if (seconds.value >= longest) void end();
      },
    });
    if (isGone) return void opened.stop();
    microphone.value = opened;
  } catch (error) {
    problem.value = problemOf(error);
  }
  isOpening.value = false;
}
async function end() {
  const opened = microphone.value;
  if (!opened) return;
  microphone.value = undefined;
  await opened.stop();
  await prepare({ data: joinedPieces(pieces), sampleRate: recordedRate });
}
async function chooseFile(event: Event) {
  const field = event.target as HTMLInputElement;
  const file = field.files?.[0];
  // So that the same file can be chosen again.
  field.value = "";
  if (!file) return;
  problem.value = undefined;
  step.value = "prepare";
  try {
    if (file.size > 100_000_000) throw new Error(`The file is ${sizeText(file.size)}. Choose one with only the 3 to 30 seconds that are needed`);
    await prepare(await readSoundFile(file));
  } catch (error) {
    problem.value = problemOf(error);
    step.value = "record";
  }
}
async function prepare(sound: RecordedSound) {
  step.value = "prepare";
  try {
    recording.value = await studio.addRecording(sound);
    prepared.value = await studio.prepare(recording.value, facts.value.language);
    facts.value = { ...facts.value, text: prepared.value.text, usesCleaned: prepared.value.isCleaned };
    step.value = "correct";
  } catch (error) {
    problem.value = problemOf(error);
    step.value = "record";
  }
}
function again() {
  recording.value = prepared.value = problem.value = undefined;
  step.value = "record";
}
async function save() {
  isSaving.value = true;
  problem.value = undefined;
  try {
    const voice = await studio.saveVoice({ recording: recording.value!, ...facts.value });
    step.value = "record";
    emit("made", voice);
  } catch (error) {
    problem.value = problemOf(error);
  }
  isSaving.value = false;
}
</script>

<template>
  <div class="maker">
    <section class="card" aria-label="New voice">
      <h2>New voice</h2>
      <template v-if="step === 'record'">
        <p class="quiet-text">Record 10 to 20 seconds in a quiet room, in the way that the voice is to speak later. Only make a voice of somebody else if they have said yes to it.</p>
        <LabelledField label="Language">
          <template #default="{ id }">
            <select :id="id" class="language" :disabled="microphone !== undefined" :value="facts.language" @change="facts = { ...facts, language: ($event.target as HTMLSelectElement).value }"><option v-for="{ value, name } in languages" :key="value" :value="value">{{ name }}</option></select>
          </template>
        </LabelledField>
        <blockquote v-if="examples[facts.language]"><small>You can read this, or say something else</small>{{ examples[facts.language] }}</blockquote>
        <div v-if="microphone" class="buttons">
          <button type="button" class="primary with-icon" @click="end"><Icon name="check" />Finish</button>
          <span role="status">Recording, {{ Math.floor(seconds) }} of {{ longest }} s</span>
          <meter :value="loudness" min="0" max="1" aria-label="How loud it is" />
        </div>
        <div v-else class="buttons">
          <button type="button" class="primary with-icon" :disabled="isOpening" @click="begin"><Icon :path="microphonePath" /><ProgressText v-if="isOpening" text="Opening" /><template v-else>Record</template></button>
          <label class="file"><input type="file" accept="audio/*,video/*" @change="chooseFile" /><span>Choose a file …</span></label>
        </div>
      </template>
      <p v-else-if="step === 'prepare'"><ProgressText text="Removing noise and transcribing" /></p>
      <template v-else>
        <p v-for="each in prepared!.problems" :key="each" role="alert">{{ each }}</p>
        <VoiceFields v-model="facts" :source="{ recording: recording! }" :has-cleaned="prepared!.isCleaned" can-change />
      </template>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <div v-if="step === 'correct'" class="buttons">
        <button type="button" class="primary" :disabled="!canSave" :title="canSave ? undefined : 'It needs a name and a text'" @click="save">Save voice</button>
        <button type="button" @click="again">Record again</button>
      </div>
    </section>
    <TryVoice v-if="step === 'correct'" :models="models" :language="facts.language" :given="{ recording: recording!, recordingText: facts.text, cleaned: facts.usesCleaned, normalized: facts.isNormalized }" />
  </div>
</template>

<style scoped>
.maker,
section {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
}

section {
  padding: calc(var(--f1-step) * 4);
}

h2,
p,
blockquote {
  margin: 0;
}

.quiet-text,
small {
  color: var(--f1-quiet);
}

blockquote {
  border-left: 3px solid var(--f1-accent);
  font-size: var(--f1-text-large);
  padding-left: calc(var(--f1-step) * 3);
}

blockquote small {
  display: block;
  font-size: var(--f1-text-small);
}

.buttons {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
}

.language {
  max-width: 14rem;
}

/* The field itself cannot look like the other buttons, so what is seen is its text. */
.file {
  position: relative;
}

.file input {
  cursor: pointer;
  inset: 0;
  opacity: 0;
  position: absolute;
}

.file span {
  align-items: center;
  background: var(--f1-raised);
  border-radius: var(--f1-radius);
  display: inline-flex;
  min-height: var(--f1-control);
  padding: 0 calc(var(--f1-step) * 3);
}

.file:focus-within span {
  outline: 2px solid var(--f1-accent);
}
</style>

<script setup lang="ts">
/** What this browser does with sound: how flows use it as a microphone and a speaker, and how answers are read aloud in it. */
import { ref } from "vue";
import { SwitchControl } from "@f1/sdk/vue";
import BrowserTalk from "./BrowserTalk.vue";
import { browserState } from "./browser-sound.ts";
import MannerFields from "./MannerFields.vue";
import PlayButton from "./PlayButton.vue";
import { readingAloud } from "./reading-aloud.ts";
import type { ShownModel, ShownVoice } from "./use-speech.ts";
import { useStudio } from "./use-studio.ts";

defineProps<{ models: readonly ShownModel[]; voices: readonly ShownVoice[] }>();
const studio = useStudio();
const problem = ref<string>();
const example: Record<string, string> = { da: "Sådan lyder svarene." };
const hear = () => {
  const { isOn: _isOn, ...manner } = readingAloud.value;
  return studio.speak({ ...manner, text: example[manner.language ?? ""] ?? "This is how answers sound." });
};
</script>

<template>
  <div class="browser">
    <section class="card" aria-label="Microphone and speaker">
      <header><h2>Microphone and speaker</h2></header>
      <p class="quiet-text">Flows can use this browser while the page is open: what they play is heard here, and what you say while you hold the button goes to them. It never listens otherwise. The browser asks for the microphone the first time. While a flow uses it, the button is also behind the microphone at the top of the page.</p>
      <p v-if="browserState === 'impossible'" role="alert">Flows can use only a browser that has opened the page with HTTPS, or on the computer that F1 runs on.</p>
      <BrowserTalk v-else />
    </section>
    <section class="card" aria-label="Read aloud">
      <header><h2>Read answers aloud</h2><SwitchControl v-model="readingAloud.isOn" label="Read answers aloud" /></header>
      <p class="quiet-text">Pages with answers, such as those of agents, then read each new one aloud in this browser, with this voice.</p>
      <MannerFields :manner="readingAloud" :models="models" :voices="voices" @change="(changes) => (readingAloud = { ...readingAloud, ...changes })" />
      <p v-if="problem" role="alert">{{ problem }}</p>
      <div><PlayButton label="Hear it" :make="hear" @problem="(now) => (problem = now)" /></div>
    </section>
  </div>
</template>

<style scoped>
.browser,
section {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
}

.browser {
  gap: calc(var(--f1-step) * 4);
  max-width: 50rem;
}

section {
  padding: calc(var(--f1-step) * 4);
}

header {
  --f1-switch-text: none;
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 3);
  justify-content: space-between;
}

h2,
p {
  margin: 0;
}

.quiet-text {
  color: var(--f1-quiet);
}
</style>

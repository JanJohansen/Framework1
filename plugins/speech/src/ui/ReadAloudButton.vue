<script setup lang="ts">
/** What `ReadAloud` of the SDK shows to other plugins: a button that turns on that what is said is read aloud, one after the other. */
import { onBeforeUnmount, ref, watch } from "vue";
import { Icon, ProgressText } from "@f1/sdk/vue";
import { loudspeakerPath } from "./drawings.ts";
import { readingAloud } from "./reading-aloud.ts";
import type { Playing } from "./sound-out.ts";
import { spokenText } from "./spoken-text.ts";
import { useLoading } from "./use-loading.ts";
import { problemOf, useStudio } from "./use-studio.ts";

const { said } = defineProps<{ said?: { readonly id: string; readonly text: string } }>();
const studio = useStudio();
const problem = ref<string>();
const loading = useLoading();
const isGenerating = ref(false);
let waiting: string[] = [];
let playing: Playing | undefined;
let isReading = false;

async function read() {
  if (isReading) return;
  isReading = true;
  while (waiting.length > 0) {
    const text = waiting.shift()!;
    try {
      const { isOn: _isOn, ...manner } = readingAloud.value;
      isGenerating.value = true;
      const sound = await studio.speak({ ...manner, text }).finally(() => (isGenerating.value = false));
      if (!readingAloud.value.isOn) break;
      playing = await studio.play(sound);
      if (!readingAloud.value.isOn) playing.stop();
      await playing.ended;
      problem.value = undefined;
    } catch (error) {
      problem.value = problemOf(error);
    }
  }
  playing = undefined;
  isReading = false;
}
function beQuiet() {
  waiting = [];
  playing?.stop();
}
watch(() => said?.id, () => {
  if (!readingAloud.value.isOn || !said) return;
  const text = spokenText(said.text);
  if (text) waiting.push(text);
  void read();
});
watch(() => readingAloud.value.isOn, (isOn) => {
  problem.value = undefined;
  if (!isOn) beQuiet();
});
onBeforeUnmount(beQuiet);
</script>

<template>
  <span class="aloud">
    <button type="button" class="with-icon" :aria-pressed="readingAloud.isOn" title="Answers are read aloud in this browser. The voice is chosen on the page Speech, under “This browser”" @click="readingAloud.isOn = !readingAloud.isOn"><Icon :path="loudspeakerPath" />Read aloud</button>
    <ProgressText v-if="isGenerating" :text="loading({ model: readingAloud.model, task: 'speak' }, 'Generating')" />
    <small v-if="problem" role="alert">{{ problem }}</small>
  </span>
</template>

<style scoped>
.aloud {
  align-items: center;
  display: inline-flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}

small {
  color: var(--f1-bad);
}
</style>

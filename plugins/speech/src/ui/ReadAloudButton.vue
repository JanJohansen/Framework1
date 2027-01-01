<script setup lang="ts">
/**
 * What `ReadAloud` of the SDK shows to other plugins: a switch for whether what is said is read aloud. It is read in parts, also while it is still written, and the next part is
 * made while the one before it is heard.
 */
import { onBeforeUnmount, ref, watch } from "vue";
import type { Playing } from "@f1/audio-sdk";
import { Icon, ProgressText, SwitchControl } from "@f1/sdk/vue";
import type { Said } from "@f1/speech-sdk";
import { canDivide } from "../types/catalog.ts";
import type { UsedModel } from "../types/index.ts";
import FallbackLine from "./FallbackLine.vue";
import { loudspeakerPath } from "./drawings.ts";
import { readingAloud } from "./reading-aloud.ts";
import { createReading } from "./reading.ts";
import { useLoading } from "./use-loading.ts";
import { useManner } from "./use-manner.ts";
import { problemOf, useStudio } from "./use-studio.ts";

const { said, textToSpeech } = defineProps<{ said?: Said; textToSpeech?: string }>();
const studio = useStudio();
const manner = useManner(() => textToSpeech);
const problem = ref<string>();
const loading = useLoading();
/** Which model spoke the last time. */
const used = ref<Partial<UsedModel>>();
/** Whether the first part is made. The others are made while something is heard. */
const isGenerating = ref(false);
const reading = createReading({ canDivide: () => canDivide(manner.value) });
if (said) reading.skip(said);
let playing: Playing | undefined;
let isReading = false;
/** Another each time that it becomes quiet, so that what was asked for before is not played. */
let round = 0;

async function read() {
  if (isReading) return;
  isReading = true;
  const mine = round;
  try {
    for (let text = reading.next(); text !== undefined; text = reading.next()) {
      isGenerating.value = playing === undefined;
      const prepared = await studio.speak({ ...manner.value, text });
      const sound = await studio.receive(prepared);
      await playing?.ended;
      if (mine !== round) {
        sound.close();
        break;
      }
      isGenerating.value = false;
      used.value = prepared;
      problem.value = undefined;
      const begun = (playing = sound.play());
      void begun.ended.then(() => {
        if (playing === begun) playing = undefined;
      });
    }
  } catch (error) {
    if (mine === round) problem.value = problemOf(error);
  }
  isGenerating.value = false;
  isReading = false;
  // What came after it became quiet, and after something went wrong.
  if (mine !== round) void read();
}
function beQuiet() {
  round++;
  reading.clear();
  playing?.stop();
  playing = undefined;
}
watch(() => said, (now) => {
  if (!now) return;
  if (readingAloud.value.isOn) {
    reading.tell(now);
    void read();
  } else if (now.isComplete ?? true) reading.skip(now);
});
watch(() => readingAloud.value.isOn, (isOn) => {
  problem.value = used.value = undefined;
  if (!isOn) beQuiet();
});
onBeforeUnmount(beQuiet);
</script>

<template>
  <span class="aloud">
    <label class="switch-label" title="Answers are read aloud in this browser. How they sound is configured on the page Speech, and is the same in every browser"><Icon :path="loudspeakerPath" />Read aloud<SwitchControl label="Read aloud" :model-value="readingAloud.isOn" @update:model-value="(isOn: boolean) => (readingAloud.isOn = isOn)" /></label>
    <ProgressText v-if="isGenerating" :text="loading({ model: manner.model, task: 'speak' }, 'Generating')" />
    <FallbackLine :used="used" />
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

.switch-label {
  align-items: center;
  display: inline-flex;
  gap: calc(var(--f1-step) * 2);
  /* The switch and its colour say it. */
  --f1-switch-text: none;
}

small[role="alert"] {
  color: var(--f1-bad);
}
</style>

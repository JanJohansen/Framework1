<script setup lang="ts">
/** What `TalkButton` of the SDK shows to other plugins: it is held while one speaks, and what was heard comes as text when it is let go of. */
import { onBeforeUnmount, ref } from "vue";
import HoldButton from "./HoldButton.vue";
import { joinedPieces, openMicrophone, recordedRate, type Microphone } from "./sound-in.ts";
import { problemOf, useStudio } from "./use-studio.ts";

defineProps<{ isDisabled?: boolean }>();
const emit = defineEmits<{ heard: [text: string] }>();
const studio = useStudio();
const state = ref<"ready" | "opening" | "listening" | "writing">("ready");
const problem = ref<string>();
/** In seconds. What is shorter is a click and not speech. */
const shortest = 0.3;
let microphone: Promise<Microphone> | undefined;
let pieces: Uint8Array[] = [];

async function begin() {
  problem.value = undefined;
  const mine: Uint8Array[] = (pieces = []);
  state.value = "opening";
  const opening = (microphone = openMicrophone({ onSound: (data) => mine.push(data) }));
  try {
    await opening;
    if (microphone === opening) state.value = "listening";
  } catch (error) {
    if (microphone !== opening) return;
    microphone = undefined;
    problem.value = problemOf(error);
    state.value = "ready";
  }
}
async function end() {
  const opened = microphone;
  if (!opened) return;
  microphone = undefined;
  const mine = pieces;
  state.value = "writing";
  try {
    await (await opened).stop();
    const data = joinedPieces(mine);
    if (data.length / 2 / recordedRate < shortest) problem.value = "Hold the button while you speak, and let go when you have finished";
    else {
      const text = (await studio.hear({ data, sampleRate: recordedRate })).trim();
      if (text) emit("heard", text);
      else problem.value = "Nothing was understood";
    }
  } catch (error) {
    problem.value = problemOf(error);
  }
  state.value = "ready";
}
onBeforeUnmount(() => void microphone?.then((opened) => opened.stop(), () => {}));
</script>

<template>
  <span class="talk">
    <span v-if="state === 'writing'" role="status">Writing what you said …</span>
    <HoldButton v-else :is-opening="state === 'opening'" :is-listening="state === 'listening'" :disabled="isDisabled" title="What you say is written, and you can read it before it is sent" @begin="begin" @end="end" />
    <small v-if="problem" role="alert">{{ problem }}</small>
  </span>
</template>

<style scoped>
.talk {
  align-items: center;
  display: inline-flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}

small {
  color: var(--f1-bad);
}
</style>

<script setup lang="ts">
/** A button that plays a sound in this browser, and stops it. The sound is asked for when the button is clicked, since it can take a while to make. */
import { onBeforeUnmount, ref, shallowRef } from "vue";
import type { Playing } from "@f1/audio-sdk";
import { Icon, ProgressText } from "@f1/sdk/vue";
import type { PreparedSound } from "../types/index.ts";
import FallbackLine from "./FallbackLine.vue";
import { useLoading } from "./use-loading.ts";
import { problemOf, useStudio } from "./use-studio.ts";

const { label, make, model } = defineProps<{ label: string; make: () => Promise<PreparedSound>; /** Which model speaks. Left out for a recording. */ model?: string; disabled?: boolean }>();
/** Why it cannot be heard, or nothing when it is tried again. */
const emit = defineEmits<{ problem: [text: string | undefined] }>();
const studio = useStudio();
const loading = useLoading();
const isMaking = ref(false);
const playing = shallowRef<Playing>();
/** What was heard the last time, with the model that made it. */
const made = shallowRef<PreparedSound>();
/** Another each time, so that what was asked for before is not played after it has been stopped. */
let latest = 0;

async function play() {
  const mine = ++latest;
  emit("problem", undefined);
  made.value = undefined;
  isMaking.value = true;
  try {
    const sound = await make();
    if (mine !== latest) return;
    made.value = sound;
    const begun = await studio.play(sound);
    if (mine !== latest) return begun.stop();
    isMaking.value = false;
    playing.value = begun;
    await begun.ended;
    if (mine === latest) playing.value = undefined;
  } catch (error) {
    if (mine !== latest) return;
    isMaking.value = false;
    emit("problem", problemOf(error));
  }
}
function stop() {
  latest++;
  playing.value?.stop();
  playing.value = undefined;
  isMaking.value = false;
}
onBeforeUnmount(stop);
</script>

<template>
  <span class="play">
    <ProgressText v-if="isMaking" :text="model === undefined ? 'Loading' : loading({ model, task: 'speak' }, 'Generating')" />
    <button v-if="isMaking || playing" type="button" class="with-icon" @click="stop"><Icon name="close" />{{ isMaking ? "Cancel" : "Stop" }}</button>
    <button v-else type="button" class="with-icon" :disabled="disabled" @click="play"><Icon name="start" />{{ label }}</button>
    <FallbackLine :used="made" />
  </span>
</template>

<style scoped>
.play {
  align-items: center;
  display: inline-flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}
</style>

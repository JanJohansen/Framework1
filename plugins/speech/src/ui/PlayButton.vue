<script setup lang="ts">
/** A button that plays a sound in this browser, and stops it. The sound is asked for when the button is clicked, since it can take a while to make. */
import { onBeforeUnmount, ref, shallowRef } from "vue";
import { Icon } from "@f1/sdk/vue";
import type { PreparedSound } from "../types/index.ts";
import type { Playing } from "./sound-out.ts";
import { problemOf, useStudio } from "./use-studio.ts";

const { label, make } = defineProps<{ label: string; make: () => Promise<PreparedSound>; disabled?: boolean }>();
/** Why it cannot be heard, or nothing when it is tried again. */
const emit = defineEmits<{ problem: [text: string | undefined] }>();
const studio = useStudio();
const isMaking = ref(false);
const playing = shallowRef<Playing>();
/** Another each time, so that what was asked for before is not played after it has been stopped. */
let latest = 0;

async function play() {
  const mine = ++latest;
  emit("problem", undefined);
  isMaking.value = true;
  try {
    const sound = await make();
    if (mine !== latest) return;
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
  <button v-if="isMaking || playing" type="button" class="with-icon" :title="isMaking ? 'The sound is being made. The first time, the model is loaded too' : undefined" @click="stop"><Icon name="close" />{{ isMaking ? "Making it …" : "Stop" }}</button>
  <button v-else type="button" class="with-icon" :disabled="disabled" @click="play"><Icon name="start" />{{ label }}</button>
</template>

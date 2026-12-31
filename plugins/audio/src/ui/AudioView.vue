<script setup lang="ts">
/** The view of the plugin, with its parts. Which one is open is in the web address. */
import { computed, ref } from "vue";
import { ProgressText, TabsControl, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import { partIn, parts } from "./address.ts";
import BrowserPart from "./BrowserPart.vue";
import GroupsPart from "./GroupsPart.vue";
import OverviewPart from "./OverviewPart.vue";
import PlayersPart from "./PlayersPart.vue";
import TalkPart from "./TalkPart.vue";
import { problemOf, useAudio } from "./use-audio.ts";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const audio = useAudio();
const isLoaded = ref(false);
void audio.ready.then(() => (isLoaded.value = true));
const part = computed(() => partIn(path));
const problem = ref<string>();

function open(next: string) {
  problem.value = undefined;
  changePath(next, { replaces: true });
}
async function run(what: () => Promise<unknown>) {
  problem.value = undefined;
  try {
    await what();
  } catch (error) {
    problem.value = problemOf(error);
  }
}
</script>

<template>
  <ViewTemplate title="Audio">
    <template #toolbar><TabsControl :model-value="part" label="Part" :tabs="parts" @update:model-value="open" /></template>
    <OverviewPart v-if="part === 'overview'" :path="path" @see="(seen) => part === 'overview' && changePath(seen, { replaces: true })" />
    <div v-else class="part">
      <p v-if="problem" role="alert">{{ problem }}</p>
      <BrowserPart v-if="part === 'browser'" />
      <p v-else-if="!isLoaded"><ProgressText text="Loading" /></p>
      <GroupsPart v-else-if="part === 'groups'" :audio="audio" :run="run" />
      <PlayersPart v-else-if="part === 'players'" :audio="audio" :run="run" />
      <TalkPart v-else :audio="audio" :run="run" />
    </div>
  </ViewTemplate>
</template>

<style scoped>
.part {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 60rem);
}

p {
  margin: 0;
}
</style>

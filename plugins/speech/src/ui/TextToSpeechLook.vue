<script setup lang="ts">
/** How a text to speech looks in the Explorer and beside a flow: its model and voice are chosen from lists, and not written as IDs. */
import { ref } from "vue";
import { Card, ObjectTemplate, PortTable } from "@f1/explorer-sdk";
import { useF1 } from "@f1/sdk/vue";
import type { Manner } from "../types/index.ts";
import FallbackLine from "./FallbackLine.vue";
import MannerFields from "./MannerFields.vue";
import { useSpeech } from "./use-speech.ts";
import { problemOf } from "./use-studio.ts";

const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const { speaking, models, voices, canChange } = useSpeech();
const problem = ref<string>();

async function choose(changes: Partial<Manner>) {
  problem.value = undefined;
  try {
    await f1.patch(id, { inputs: Object.fromEntries(Object.entries(changes).map(([input, value]) => [input, { value }])) });
  } catch (error) {
    problem.value = problemOf(error);
  }
}
</script>

<template>
  <ObjectTemplate>
    <template #control>
      <Card title="How it speaks" spaced>
        <template v-for="node in speaking.filter((each) => each.id === id)" :key="node.id">
          <MannerFields :manner="node" :models="models" :voices="voices" :disabled="!canChange" @change="choose" />
          <FallbackLine :used="node.used" />
        </template>
        <p v-if="problem" role="alert">{{ problem }}</p>
      </Card>
      <PortTable :ports="['say', 'stop', 'loadModel', 'modelState', 'usedModel', 'fallbackReason', 'isSpeaking', 'audio', 'finished']" />
    </template>
  </ObjectTemplate>
</template>

<style scoped>
p {
  margin: calc(var(--f1-step) * 2) 0 0;
}
</style>

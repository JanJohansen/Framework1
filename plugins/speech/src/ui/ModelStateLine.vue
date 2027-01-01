<script setup lang="ts">
/** The state of the model of a text to speech or a speech to text, with a button that loads it. Shows nothing when the state is not known. */
import { ProgressText, useF1 } from "@f1/sdk/vue";
import type { RealModelState } from "../types/index.ts";

const { id, name, state } = defineProps<{ /** The object that uses the model. */ id: string; name: string; state?: RealModelState }>();
const f1 = useF1();
const texts: Record<RealModelState, string> = { "not-installed": "Model not installed", installing: "Installing model", installed: "Model not loaded", loading: "Loading model", ready: "Model loaded" };
/** Why it failed is shown by the object itself, in its error. */
const load = () => f1.call(`${id}:calls.loadModel`).catch(() => {});
</script>

<template>
  <div v-if="state" class="model-state">
    <ProgressText v-if="state === 'installing' || state === 'loading'" :text="texts[state]" />
    <span v-else role="status" :class="state">{{ texts[state] }}</span>
    <button v-if="state === 'installed'" type="button" title="The first use is then fast. It is unloaded again when nobody uses it" :aria-label="`Load the model of ${name}`" @click="load">Load model</button>
  </div>
</template>

<style scoped>
.model-state {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 3);
}

.ready {
  color: var(--f1-good);
}
</style>

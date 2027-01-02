<script setup lang="ts">
/** The models of an agent in order, chosen from those that its harness has now. */
import { computed } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { useModelText } from "./use-model-text.ts";

const { models, harness } = defineProps<{ models: readonly string[]; harness?: string }>();
const emit = defineEmits<{ change: [models: string[]] }>();
const f1 = useF1();
const textOf = useModelText();
const harnesses = f1.subscribe({ type: "harness-type@1", online: true }, ["outputs.models.value", "outputs.problem.value"]);
const chosen = computed(() => harnesses.data[`${harness}/type`]?.outputs);
const others = computed(() => ((chosen.value?.models?.value as string[] | undefined) ?? []).filter((model) => !models.includes(model)));

function choose(event: Event) {
  const list = event.target as HTMLSelectElement;
  emit("change", [...models, list.value]);
  list.value = "";
}
</script>

<template>
  <div class="models" role="group" aria-label="Models">
    <span>Models</span>
    <small>{{ models.length ? "The first that can be used is used." : "The one that is loaded is used." }}</small>
    <div v-for="(model, index) in models" :key="model" class="model">
      <span>{{ index + 1 }}. {{ textOf(model) }}</span>
      <button type="button" class="quiet" :disabled="index === 0" :aria-label="`Use ${textOf(model)} earlier`" title="Earlier" @click="emit('change', models.with(index, models[index - 1]!).with(index - 1, model))">↑</button>
      <button type="button" class="quiet" :aria-label="`Do not use ${textOf(model)}`" title="Do not use it" @click="emit('change', models.filter((each) => each !== model))">✕</button>
    </div>
    <select v-if="others.length" aria-label="Add a model" @change="choose"><option value="">Add a model …</option><option v-for="model in others" :key="model" :value="model">{{ textOf(model) }}</option></select>
    <small v-if="chosen?.problem?.value" class="problem">{{ chosen.problem.value }}</small>
  </div>
</template>

<style scoped>
.models { display: grid; gap: var(--f1-step); }
.model { align-items: center; display: flex; }
.model span { flex: 1; overflow-wrap: anywhere; }
small { color: var(--f1-quiet); }
.problem { color: var(--f1-bad); }
</style>

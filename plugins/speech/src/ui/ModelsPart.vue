<script setup lang="ts">
/** The models: how each of them is, its licence and its size, and what an administrator does with it. Below them are the settings of the plugin. */
import { ref } from "vue";
import { sizeText } from "@f1/sdk";
import { ConfigurationEditor, ProgressText, useF1 } from "@f1/sdk/vue";
import AskFirst from "./AskFirst.vue";
import type { ShownModel } from "./use-speech.ts";
import { problemOf } from "./use-studio.ts";

defineProps<{ models: readonly ShownModel[]; canChange: boolean }>();
const f1 = useF1();
const problem = ref<{ id: string; text: string }>();
const asked = ref<{ model: ShownModel; what: "install" | "uninstall" }>();
const tasks = { speak: "Text to speech", hear: "Speech to text", clean: "Removes noise" };
const states = { "not-installed": "Not installed", installing: "Installing", installed: "Not loaded", loading: "Loading", ready: "Loaded", elsewhere: "On the other computer" };
const sizeOf = ({ downloads }: ShownModel) => sizeText(downloads * 1e9);

async function call({ id }: ShownModel, what: string) {
  problem.value = undefined;
  try {
    await f1.call(`speech/${id}:calls.${what}`);
  } catch (error) {
    problem.value = { id, text: problemOf(error) };
  }
}
</script>

<template>
  <div class="models">
    <section class="card" aria-label="Models">
      <article v-for="model in models" :key="model.id" :aria-label="model.title">
        <div class="about">
          <h2>{{ model.title }} <small>{{ tasks[model.task] }}</small></h2>
          <p>{{ model.description }}.</p>
          <p class="facts">
            <span>{{ model.languages }}</span>
            <span>{{ model.needsGraphicsCard ? "Needs a graphics card from NVIDIA" : "Runs on the processor" }}</span>
            <span>Downloads {{ sizeOf(model) }}</span>
            <a :href="model.licenceLink" target="_blank" rel="noopener">{{ model.licence }}</a>
          </p>
          <p v-if="problem?.id === model.id || model.problem" role="alert">{{ problem?.id === model.id ? problem.text : model.problem }}</p>
        </div>
        <div class="state">
          <ProgressText v-if="model.state === 'installing' || model.state === 'loading'" :text="(model.state === 'installing' && model.progress) || states[model.state]" />
          <span v-else :class="model.state" role="status">{{ states[model.state] }}</span>
          <button v-if="canChange && model.state === 'not-installed'" type="button" :aria-label="`Install ${model.title}`" @click="asked = { model, what: 'install' }">Install …</button>
          <button v-if="model.state === 'installed'" type="button" title="The first use is then fast. It is unloaded again when nobody uses it" :aria-label="`Load ${model.title}`" @click="call(model, 'load')">Load</button>
          <button v-if="model.state === 'ready'" type="button" title="Releases its memory" :aria-label="`Unload ${model.title}`" @click="call(model, 'unload')">Unload</button>
          <button v-if="canChange && (model.state === 'installed' || model.state === 'ready')" type="button" class="quiet" :aria-label="`Uninstall ${model.title}`" @click="asked = { model, what: 'uninstall' }">Uninstall …</button>
        </div>
      </article>
    </section>
    <section class="card settings" aria-label="Settings">
      <h2>Settings</h2>
      <p class="quiet-text">One computer can run the models for the others. Give both the same key, and give the others its address. What is said is not encrypted on its way between them, so only use it in a network that you trust.</p>
      <ConfigurationEditor object="speech/settings" />
    </section>
    <AskFirst v-if="asked?.what === 'install'" :title="`Install ${asked.model.title}?`" action="Install" :carry-out="() => f1.call(`speech/${asked!.model.id}:calls.install`)" @close="asked = undefined">
      <p>It is installed on the computer that F1 runs on, and about {{ sizeOf(asked.model) }} is downloaded. It takes some minutes, and you can do something else meanwhile.</p>
      <p>Its licence is <a :href="asked.model.licenceLink" target="_blank" rel="noopener">{{ asked.model.licence }}</a>.</p>
      <p v-if="asked.model.needsGraphicsCard">It needs a graphics card from NVIDIA.</p>
    </AskFirst>
    <AskFirst v-if="asked?.what === 'uninstall'" :title="`Uninstall ${asked.model.title}?`" action="Uninstall" doing="Uninstalling" is-danger :carry-out="() => f1.call(`speech/${asked!.model.id}:calls.uninstall`)" @close="asked = undefined">
      <p>Its files are removed. Voices and snippets stay, but what uses this model does not speak or hear until it is installed again.</p>
    </AskFirst>
  </div>
</template>

<style scoped>
.models {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr);
  max-width: 60rem;
}

article {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

article + article {
  border-top: 1px solid var(--f1-line);
}

.about {
  display: grid;
  flex: 1 1 20rem;
  gap: var(--f1-step);
  min-width: 0;
}

h2,
p {
  margin: 0;
}

small,
.facts,
.quiet-text {
  color: var(--f1-quiet);
}

small {
  font-weight: normal;
}

.facts {
  display: flex;
  flex-wrap: wrap;
  font-size: var(--f1-text-small);
  gap: var(--f1-step) calc(var(--f1-step) * 4);
}

a {
  color: var(--f1-accent);
}

.state {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}

.ready {
  color: var(--f1-good);
}

.not-installed,
.installed,
.elsewhere {
  color: var(--f1-quiet);
}

.settings {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 4);
}
</style>

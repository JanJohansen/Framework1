<script setup lang="ts">
/** What flows and agents use: the instances of text to speech and speech to text. They are made here or in the flow editor, and removed here. */
import { ref } from "vue";
import { Icon, IconButton, useF1 } from "@f1/sdk/vue";
import AskFirst from "./AskFirst.vue";
import FallbackLine from "./FallbackLine.vue";
import LabelledField from "./LabelledField.vue";
import MannerFields from "./MannerFields.vue";
import ModelStateLine from "./ModelStateLine.vue";
import PlayButton from "./PlayButton.vue";
import { freeName, isUsable, type ShownModel, type ShownNode, type ShownVoice } from "./use-speech.ts";
import { problemOf, useStudio } from "./use-studio.ts";

const { speaking, hearing } = defineProps<{ /** The instances of text to speech. */ speaking: readonly ShownNode[]; /** The instances of speech to text. */ hearing: readonly ShownNode[]; models: readonly ShownModel[]; voices: readonly ShownVoice[]; canChange: boolean }>();
const f1 = useF1();
const studio = useStudio();
const problem = ref<string>();
const removing = ref<ShownNode>();

async function run(what: () => Promise<unknown>) {
  problem.value = undefined;
  try {
    await what();
  } catch (error) {
    problem.value = problemOf(error);
  }
}
/** An input takes one value at a time, and a model can come with a language that it knows. */
const choose = (id: string, changes: object) => run(() => f1.patch(id, { inputs: Object.fromEntries(Object.entries(changes).map(([input, value]) => [input, { value }])) }));
const example: Record<string, string> = { da: "Sådan lyder jeg." };
/** Only in this browser, and not where its audio is linked to. */
const hear = ({ model, voice, style, language }: ShownNode) => studio.speak({ model, voice, style, language, text: example[language] ?? "This is how I sound." });
const rename = (id: string, event: Event) => run(() => f1.call(`${id}:calls.rename`, { name: (event.target as HTMLInputElement).value }));
</script>

<template>
  <div class="flows">
    <p class="intro">In the flow editor, new ones are under Blocks, in Audio, and those that are here are among the objects. Link an event to “Say” of a text to speech, and its audio to a browser or a speaker group. Link the microphone of a browser to a speech to text, and “Transcript” to what is to happen. An agent can have one that reads its answers aloud, and the default for the others is in the settings under Models.</p>
    <p v-if="problem" role="alert">{{ problem }}</p>
    <section class="card" aria-label="Text to speech">
      <h2 class="card-heading"><span>Text to speech</span><button v-if="canChange" type="button" class="with-icon" @click="run(() => studio.makeTextToSpeech(freeName('Text to speech', speaking)))"><Icon name="add" />New text to speech</button></h2>
      <p v-if="speaking.length === 0" class="empty">There are none yet.</p>
      <article v-for="node in speaking" :key="node.id" :aria-label="node.name">
        <header>
          <LabelledField label="Name"><template #default="{ id }"><input :id="id" maxlength="80" :value="node.name" :disabled="!canChange" @change="rename(node.id, $event)" /></template></LabelledField>
          <span v-if="node.isActive" class="active" role="status">Speaking</span>
          <span class="space" />
          <IconButton v-if="canChange" icon="remove" :label="`Remove ${node.name}`" title="Remove" is-danger @click="removing = node" />
        </header>
        <MannerFields :manner="node" :models="models" :voices="voices" :disabled="!canChange" @change="(changes) => choose(node.id, changes)" />
        <ModelStateLine :id="node.id" :name="node.name" :state="node.modelState" />
        <FallbackLine :used="node.used" />
        <p v-if="node.problem" role="alert">{{ node.problem }}</p>
        <div><PlayButton label="Play" :model="node.model" :make="() => hear(node)" @problem="(now) => (problem = now)" /></div>
      </article>
    </section>
    <section class="card" aria-label="Speech to text">
      <h2 class="card-heading"><span>Speech to text</span><button v-if="canChange" type="button" class="with-icon" @click="run(() => studio.makeSpeechToText(freeName('Speech to text', hearing)))"><Icon name="add" />New speech to text</button></h2>
      <p v-if="hearing.length === 0" class="empty">There are none yet.</p>
      <article v-for="node in hearing" :key="node.id" :aria-label="node.name">
        <header>
          <LabelledField label="Name"><template #default="{ id }"><input :id="id" maxlength="80" :value="node.name" :disabled="!canChange" @change="rename(node.id, $event)" /></template></LabelledField>
          <LabelledField label="Model">
            <template #default="{ id }">
              <select :id="id" :value="node.model" :disabled="!canChange" @change="choose(node.id, { model: ($event.target as HTMLSelectElement).value })">
                <option v-for="model in models.filter(({ task }) => task === 'hear')" :key="model.id" :value="model.id">{{ model.title }}{{ isUsable(model) ? "" : " (not installed)" }}</option>
              </select>
            </template>
          </LabelledField>
          <span v-if="node.isActive" class="active" role="status">Listening</span>
          <span class="space" />
          <IconButton v-if="canChange" icon="remove" :label="`Remove ${node.name}`" title="Remove" is-danger @click="removing = node" />
        </header>
        <ModelStateLine :id="node.id" :name="node.name" :state="node.modelState" />
        <FallbackLine :used="node.used" />
        <p v-if="node.problem" role="alert">{{ node.problem }}</p>
      </article>
    </section>
    <AskFirst v-if="removing" :title="`Remove ${removing.name}?`" action="Remove" is-danger :carry-out="() => f1.call(`${removing!.id}:calls.remove`)" @close="removing = undefined">
      <p>Flows that use it then do nothing at that place, and agents use the default.</p>
    </AskFirst>
  </div>
</template>

<style scoped>
.flows {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr);
  max-width: 60rem;
}

p {
  margin: 0;
}

.intro,
.empty {
  color: var(--f1-quiet);
}

.card-heading {
  flex-wrap: wrap;
  justify-content: space-between;
}

.empty,
article {
  border-top: 1px solid var(--f1-line);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

article {
  display: grid;
  gap: calc(var(--f1-step) * 2.5);
  grid-template-columns: minmax(0, 1fr);
}

header {
  align-items: end;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 3);
}

.active {
  align-self: center;
  color: var(--f1-good);
}

.space {
  flex: 1;
}
</style>

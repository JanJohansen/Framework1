<script setup lang="ts">
/** The objects that flows use: text to speech and speech to text. They are made here, and then found among the objects in the flow editor. */
import { ref } from "vue";
import { Icon, IconButton, useF1 } from "@f1/sdk/vue";
import AskFirst from "./AskFirst.vue";
import LabelledField from "./LabelledField.vue";
import MannerFields from "./MannerFields.vue";
import { isUsable, type ShownModel, type ShownNode, type ShownVoice } from "./use-speech.ts";
import { problemOf, useStudio } from "./use-studio.ts";

const { speakers, listeners } = defineProps<{ speakers: readonly ShownNode[]; listeners: readonly ShownNode[]; models: readonly ShownModel[]; voices: readonly ShownVoice[]; canChange: boolean }>();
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
/** A name that is not used, which can be changed afterwards. */
function freeName(name: string, others: readonly ShownNode[]) {
  let number = 1;
  while (others.some((other) => other.name === (number === 1 ? name : `${name} ${number}`))) number++;
  return number === 1 ? name : `${name} ${number}`;
}
/** An input takes one value at a time, and a model can come with a language that it knows. */
const choose = (id: string, changes: object) => run(() => f1.patch(id, { inputs: Object.fromEntries(Object.entries(changes).map(([input, value]) => [input, { value }])) }));
const rename = (id: string, event: Event) => run(() => f1.call(`${id}:calls.rename`, { name: (event.target as HTMLInputElement).value }));
</script>

<template>
  <div class="flows">
    <p class="intro">What is here is found among the objects in the flow editor. Link an event to “Say” of a text to speech, and its sound to a browser that has its sound turned on. Link the microphone of a browser to a speech to text, and “Heard” to what is to happen.</p>
    <p v-if="problem" role="alert">{{ problem }}</p>
    <section class="card" aria-label="Text to speech">
      <h2 class="card-heading"><span>Text to speech</span><button v-if="canChange" type="button" class="with-icon" @click="run(() => studio.makeSpeaker(freeName('Speaker', speakers)))"><Icon name="add" />New text to speech</button></h2>
      <p v-if="speakers.length === 0" class="empty">There are none yet.</p>
      <article v-for="node in speakers" :key="node.id" :aria-label="node.name">
        <header>
          <LabelledField label="Name"><template #default="{ id }"><input :id="id" maxlength="80" :value="node.name" :disabled="!canChange" @change="rename(node.id, $event)" /></template></LabelledField>
          <span v-if="node.isActive" class="active" role="status">Speaking</span>
          <span class="space" />
          <IconButton v-if="canChange" icon="remove" :label="`Remove ${node.name}`" title="Remove" is-danger @click="removing = node" />
        </header>
        <MannerFields :manner="node" :models="models" :voices="voices" :disabled="!canChange" @change="(changes) => choose(node.id, changes)" />
        <p v-if="node.problem" role="alert">{{ node.problem }}</p>
      </article>
    </section>
    <section class="card" aria-label="Speech to text">
      <h2 class="card-heading"><span>Speech to text</span><button v-if="canChange" type="button" class="with-icon" @click="run(() => studio.makeListener(freeName('Listener', listeners)))"><Icon name="add" />New speech to text</button></h2>
      <p v-if="listeners.length === 0" class="empty">There are none yet.</p>
      <article v-for="node in listeners" :key="node.id" :aria-label="node.name">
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
        <p v-if="node.problem" role="alert">{{ node.problem }}</p>
      </article>
    </section>
    <AskFirst v-if="removing" :title="`Remove ${removing.name}?`" action="Remove" is-danger :carry-out="() => f1.call(`${removing!.id}:calls.remove`)" @close="removing = undefined">
      <p>Flows that use it then do nothing at that place.</p>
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

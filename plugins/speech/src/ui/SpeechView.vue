<script setup lang="ts">
/** The view of the plugin, with its parts: the voices, the snippets, what flows use, the sound of this browser, and the models. What is open is in the web address. */
import { computed, ref, watch } from "vue";
import { ProgressText, TabsControl, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import { parts, pathOf, placeIn, type Part, type SpeechPlace } from "./address.ts";
import BrowserPart from "./BrowserPart.vue";
import FlowsPart from "./FlowsPart.vue";
import ModelsPart from "./ModelsPart.vue";
import NameList from "./NameList.vue";
import SnippetEditor from "./SnippetEditor.vue";
import { isUsable, useSpeech } from "./use-speech.ts";
import VoiceDetails from "./VoiceDetails.vue";
import VoiceMaker from "./VoiceMaker.vue";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const { isLoaded, ready, canChange, models, voices, snippets, speakers, listeners } = useSpeech();
const hasAll = ref(false);
void ready.then(() => (hasAll.value = true));

const place = computed(() => placeIn(path));
const go = (next: SpeechPlace) => changePath(pathOf(next));
const goToPart = (part: string) => changePath(pathOf({ part: part as Part }), { replaces: true });
const isList = computed(() => place.value.part === "voices" || place.value.part === "snippets");
const voice = computed(() => voices.value.find(({ id }) => id === place.value.open));
const snippet = computed(() => snippets.value.find(({ id }) => id === place.value.open));
const isElsewhere = computed(() => models.value.some(({ state }) => state === "elsewhere"));
const mayMakeVoices = computed(() => canChange.value && !isElsewhere.value);
const nothingSpeaks = computed(() => hasAll.value && !models.value.some((model) => model.task === "speak" && isUsable(model)));

/** On a phone, the list covers the rest, so it closes when something has been opened. */
const isNarrow = matchMedia("(max-width: 700px)").matches;
const isListOpen = ref(true);
watch(place, ({ open, isNew }) => isNarrow && (isListOpen.value = !open && !isNew), { immediate: true });
</script>

<template>
  <ViewTemplate title="Speech" :left-open="isListOpen" @update:left-open="(now) => (isListOpen = now)">
    <template #toolbar><TabsControl :model-value="place.part" label="Part" :tabs="parts" @update:model-value="goToPart" /></template>
    <template v-if="isList" #left>
      <NameList v-if="place.part === 'voices'" key="voices" label="Voices" :entries="voices" :opened="place.open" :new-text="mayMakeVoices ? 'New voice' : undefined" empty-text="There are no voices yet." @open="(id) => go({ part: 'voices', open: id })" @new="go({ part: 'voices', isNew: true })" />
      <NameList v-else key="snippets" label="Snippets" :entries="snippets" :opened="place.open" :new-text="canChange ? 'New snippet' : undefined" empty-text="There are no snippets yet." @open="(id) => go({ part: 'snippets', open: id })" @new="go({ part: 'snippets', isNew: true })" />
    </template>
    <p v-if="!isLoaded"><ProgressText text="Loading" /></p>
    <div v-else class="part">
      <p v-if="nothingSpeaks && place.part !== 'models'" class="notice">No model that speaks is installed yet. <button type="button" @click="go({ part: 'models' })">Show the models</button></p>
      <template v-if="place.part === 'voices'">
        <VoiceMaker v-if="place.isNew && mayMakeVoices" :models="models" @made="(id) => go({ part: 'voices', open: id })" />
        <VoiceDetails v-else-if="voice" :key="voice.id" :voice="voice" :models="models" :can-change="canChange" @removed="go({ part: 'voices' })" />
        <p v-else-if="place.open && hasAll" class="quiet-text">The voice is not there any more.</p>
        <p v-else class="quiet-text">A voice is made from a short recording of somebody who speaks. {{ isElsewhere ? "New ones are made on the computer that runs the models." : canChange ? "Choose one in the list, or make a new one." : "An administrator makes new ones." }}</p>
      </template>
      <template v-else-if="place.part === 'snippets'">
        <SnippetEditor v-if="place.isNew && canChange" key="new" :models="models" :voices="voices" can-change @made="(id) => go({ part: 'snippets', open: id })" />
        <SnippetEditor v-else-if="snippet" :key="snippet.id" :snippet="snippet" :models="models" :voices="voices" :can-change="canChange" @removed="go({ part: 'snippets' })" />
        <p v-else-if="place.open && hasAll" class="quiet-text">The snippet is not there any more.</p>
        <p v-else class="quiet-text">A snippet is a text that is saved with its voice and how it is said, such as “The washing machine is done”. A flow can say it.</p>
      </template>
      <FlowsPart v-else-if="place.part === 'flows'" :speakers="speakers" :listeners="listeners" :models="models" :voices="voices" :can-change="canChange" />
      <BrowserPart v-else-if="place.part === 'browser'" :models="models" :voices="voices" />
      <ModelsPart v-else :models="models" :can-change="canChange" />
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

.quiet-text {
  color: var(--f1-quiet);
}

.notice {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}
</style>

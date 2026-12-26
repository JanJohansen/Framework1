<script setup lang="ts">
/**
 * The view of the plugin, with its three parts: Browse, where several outputs are seen below the same axis of time, Recording, where one decides what is recorded, and
 * Policies, about how long it is kept and how much room it takes.
 * What one sees is in the web address, see `address.ts`. Each part is remembered while the view is open, so that one can go between them.
 */
import { computed, ref, watch } from "vue";
import { useViewPath, ViewTemplate } from "@f1/sdk/vue";
import { mostShown, pathOf, placeIn, textOfOutput, usualRecording, type BrowsePlace, type HistoryPlace, type OutputPlace, type RecordingPlace } from "./address.ts";
import BrowsePart from "./BrowsePart.vue";
import OutputPicker from "./OutputPicker.vue";
import PoliciesPart from "./PoliciesPart.vue";
import RecordingPart from "./RecordingPart.vue";
import { useDescriptions } from "./use-descriptions.ts";
import { useHome } from "./use-home.ts";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const { objects, isLoaded, canChange } = useHome();
const descriptions = useDescriptions();

const place = computed<HistoryPlace>(() => placeIn(path));
const browse = ref(placeIn(undefined) as BrowsePlace);
const recording = ref<RecordingPlace>(usualRecording);
watch(place, (now) => {
  if (now.part === "browse") browse.value = now;
  if (now.part === "recording") recording.value = now;
}, { immediate: true });

/** Changing how one sees the same thing is no step for the back button. */
const change = (next: HistoryPlace) => changePath(pathOf(next), { replaces: true });
const go = (next: HistoryPlace) => changePath(pathOf(next));

const isShown = (output: OutputPlace) => browse.value.shown.some((each) => textOfOutput(each) === textOfOutput(output));
function toggle(output: OutputPlace) {
  const { shown } = browse.value;
  if (isShown(output)) change({ ...browse.value, shown: shown.filter((each) => textOfOutput(each) !== textOfOutput(output)) });
  else if (shown.length < mostShown) change({ ...browse.value, shown: [...shown, output] });
}
/** From the list of what is recorded, together with what was there already if there is room for it. */
function browseTo(output: OutputPlace) {
  const others = browse.value.shown.filter((each) => textOfOutput(each) !== textOfOutput(output));
  go({ ...browse.value, shown: [...others.slice(0, mostShown - 1), output] });
}

/** On a phone, the list covers the rest, so it is only there when it is wanted. */
const isNarrow = matchMedia("(max-width: 700px)").matches;
const isPickerOpen = ref(!isNarrow || browse.value.shown.length === 0);
</script>

<template>
  <ViewTemplate title="History" left-title="What has been recorded" :left-open="isPickerOpen" @update:left-open="(open) => (isPickerOpen = open)">
    <template #toolbar>
      <div class="parts" role="group" aria-label="Part">
        <button type="button" :aria-pressed="place.part === 'browse'" @click="go(browse)">Browse</button>
        <button type="button" :aria-pressed="place.part === 'recording'" @click="go(recording)">Recording</button>
        <button type="button" :aria-pressed="place.part === 'policies'" @click="go({ part: 'policies' })">Policies</button>
      </div>
    </template>
    <template v-if="place.part === 'browse'" #left>
      <OutputPicker :objects="objects" :is-loaded="isLoaded" :shown="browse.shown" :descriptions="descriptions" @toggle="toggle" />
    </template>
    <BrowsePart v-if="place.part === 'browse'" :place="browse" :objects="objects" :descriptions="descriptions" :is-list-open="isPickerOpen" @change="change" @remove="toggle" @choose="isPickerOpen = true" />
    <RecordingPart v-else-if="place.part === 'recording'" :place="recording" :objects="objects" :is-loaded="isLoaded" :can-change="canChange" :descriptions="descriptions" @change="change" @browse="browseTo" />
    <PoliciesPart v-else :objects="objects" :is-loaded="isLoaded" :can-change="canChange" :descriptions="descriptions" />
  </ViewTemplate>
</template>

<style scoped>
.parts {
  display: flex;
  gap: 0.25rem;
}

.parts [aria-pressed="true"],
.parts [aria-pressed="true"]:hover {
  background: var(--f1-selected);
  box-shadow: inset 0 0 0 1px var(--f1-accent);
}
</style>

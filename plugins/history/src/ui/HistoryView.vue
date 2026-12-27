<script setup lang="ts">
/**
 * The view of the plugin, with its three parts: Browse, where several outputs are seen below the same axis of time, Recording, where one decides what is recorded, and
 * Policies, about how long it is kept and how much room it takes.
 * What one sees in Browse can be saved as a view, which is opened again from the left panel.
 * What one sees is in the web address, see `address.ts`. Each part is remembered while the view is open, so that one can go between them.
 */
import { computed, ref, watch } from "vue";
import { TabsControl, useViewPath, ViewTemplate, type TreeActions } from "@f1/sdk/vue";
import { isSameSeen } from "../types/saved-view.ts";
import { emptyBrowse, listOf, mostShown, pathOf, placeIn, textOfOutput, usualRecording, withList, type BrowseList, type BrowsePlace, type HistoryPlace, type OutputPlace, type RecordingPlace } from "./address.ts";
import BrowsePart from "./BrowsePart.vue";
import OutputPicker from "./OutputPicker.vue";
import PoliciesPart from "./PoliciesPart.vue";
import RecordingPart from "./RecordingPart.vue";
import SavedViewList from "./SavedViewList.vue";
import { useDescriptions } from "./use-descriptions.ts";
import { useHome } from "./use-home.ts";
import { useSavedViews } from "./use-saved-views.ts";
import ViewBar from "./ViewBar.vue";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const { objects, isLoaded, canChange } = useHome();
const descriptions = useDescriptions();
const views = useSavedViews();

const place = computed<HistoryPlace>(() => placeIn(path));
const lastBrowse = ref<BrowsePlace>(emptyBrowse);
const recording = ref<RecordingPlace>(usualRecording);
watch(place, (now) => {
  if (now.part === "browse") lastBrowse.value = now;
  if (now.part === "recording") recording.value = now;
}, { immediate: true });

/** The saved view that is open, if it exists. */
const opened = computed(() => (lastBrowse.value.view === undefined ? undefined : views.byId.value.get(lastBrowse.value.view)));
/** With what one sees. The address leaves that out when it is what the open view has. */
const browse = computed<BrowsePlace>(() => (opened.value && !lastBrowse.value.isChanged ? { ...lastBrowse.value, ...opened.value.seen } : lastBrowse.value));

/** Changing how one sees the same thing is no step for the back button. */
const change = (next: HistoryPlace) => changePath(pathOf(next), { replaces: true });
const go = (next: HistoryPlace) => changePath(pathOf(next));

/** The place says itself whether one still sees what the open view has. */
function compared({ isChanged: _before, ...next }: BrowsePlace): BrowsePlace {
  const isSame = next.view === undefined || (opened.value !== undefined && isSameSeen(opened.value.seen, next));
  return isSame ? next : { ...next, isChanged: true };
}
const changeBrowse = (next: BrowsePlace) => change(compared(next));

const isShown = (output: OutputPlace) => browse.value.shown.some((each) => textOfOutput(each) === textOfOutput(output));
function toggle(output: OutputPlace) {
  const { shown } = browse.value;
  if (isShown(output)) changeBrowse({ ...browse.value, shown: shown.filter((each) => textOfOutput(each) !== textOfOutput(output)) });
  else if (shown.length < mostShown) changeBrowse({ ...browse.value, shown: [...shown, output] });
}
/** From the list of what is recorded, together with what was there already if there is room for it. */
function browseTo(output: OutputPlace) {
  const others = browse.value.shown.filter((each) => textOfOutput(each) !== textOfOutput(output));
  go(compared({ ...browse.value, shown: [...others.slice(0, mostShown - 1), output] }));
}

/** On a phone, the list covers the rest, so it is only there when it is wanted. */
const isNarrow = matchMedia("(max-width: 700px)").matches;
const isListOpen = ref(!isNarrow || (lastBrowse.value.shown.length === 0 && lastBrowse.value.view === undefined));

const asking = ref<"new" | "period">();
watch(() => lastBrowse.value.view, () => (asking.value = undefined));
const lists = [{ value: "saved", name: "Views" }, { value: "build", name: "Build" }];
const newView = withList(emptyBrowse, "build");
const isBuilding = computed(() => isListOpen.value && listOf(browse.value) === "build");
function build() {
  change(withList(lastBrowse.value, "build"));
  isListOpen.value = true;
}
function openView(view: string) {
  go({ ...emptyBrowse, view });
  if (isNarrow) isListOpen.value = false;
}
/** Shows a view as it is saved, after it has been changed or saved. Another one than before is a step for the back button. */
function showSaved(view: string) {
  if (view === lastBrowse.value.view) change({ ...emptyBrowse, view, ...(lastBrowse.value.list && { list: lastBrowse.value.list }) });
  else go({ ...emptyBrowse, view });
}
const viewActions: TreeActions = {
  ...views.actions,
  async remove(view) {
    const { view: _view, isChanged: _isChanged, ...seen } = browse.value;
    await views.actions.remove(view);
    // One goes on looking at the same, which is only not saved any more.
    if (lastBrowse.value.view === view) change(withList(seen, "saved"));
  },
};
</script>

<template>
  <ViewTemplate title="History" :left-open="isListOpen" @update:left-open="(open) => (isListOpen = open)">
    <template #toolbar>
      <div class="parts" role="group" aria-label="Part">
        <button type="button" :aria-pressed="place.part === 'browse'" @click="go(lastBrowse)">Browse</button>
        <button type="button" :aria-pressed="place.part === 'recording'" @click="go(recording)">Recording</button>
        <button type="button" :aria-pressed="place.part === 'policies'" @click="go({ part: 'policies' })">Policies</button>
      </div>
    </template>
    <template v-if="place.part === 'browse'" #left>
      <TabsControl :model-value="listOf(browse)" label="What is listed" :tabs="lists" @update:model-value="(list) => change(withList(lastBrowse, list as BrowseList))">
        <div class="list">
          <template v-if="listOf(browse) === 'build'">
            <button v-if="browse.view !== undefined || browse.shown.length > 0" type="button" title="Begins with nothing chosen" @click="go(newView)">New view</button>
            <OutputPicker :objects="objects" :is-loaded="isLoaded" :shown="browse.shown" :descriptions="descriptions" @toggle="toggle" />
          </template>
          <SavedViewList v-else :entries="views.entries.value" :actions="viewActions" :is-loaded="views.isLoaded.value" :can-change="views.canChange.value" :opened="browse.view" @open="openView" />
        </div>
      </TabsControl>
    </template>
    <template v-if="place.part === 'browse'">
      <p v-if="browse.view !== undefined && !views.isLoaded.value">Loading …</p>
      <div v-else class="browsing">
        <ViewBar v-model:asking="asking" :place="browse" :view="opened" :views="views" @open="showSaved" />
        <BrowsePart :place="browse" :objects="objects" :descriptions="descriptions" :is-building="isBuilding" @change="changeBrowse" @remove="toggle" @build="build">
          <template #actions>
            <button v-if="browse.view === undefined && browse.shown.length > 0 && !asking" type="button" :disabled="!views.canChange.value" @click="asking = 'new'">Save view …</button>
          </template>
        </BrowsePart>
      </div>
    </template>
    <RecordingPart v-else-if="place.part === 'recording'" :place="recording" :objects="objects" :is-loaded="isLoaded" :can-change="canChange" :descriptions="descriptions" @change="change" @browse="browseTo" />
    <PoliciesPart v-else :objects="objects" :is-loaded="isLoaded" :can-change="canChange" :descriptions="descriptions" />
  </ViewTemplate>
</template>

<style scoped>
.list,
.browsing {
  display: grid;
  gap: 0.75rem;
  grid-template-columns: minmax(0, 1fr);
}

.list {
  padding-top: 0.6rem;
}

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

<script setup lang="ts">
/**
 * The Explorer's parts: Objects, the list of every object that exists with the selected one beside it, Programs, the cards of what is
 * running, and Architecture, who uses whose objects. The part and what is selected are in the web address, see `location.ts`. In Objects
 * the filters and the search start empty each time the view is opened, so that a forgotten one cannot hide objects. The subscriptions of
 * Programs and Architecture are made only while one of them is open.
 */
import { computed, onScopeDispose, ref, watch } from "vue";
import { appFrom } from "@f1/sdk";
import { ProgressText, TabsControl, useF1, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import ArchitectureView from "./ArchitectureView.vue";
import LineDetails from "./LineDetails.vue";
import ObjectDetails from "./ObjectDetails.vue";
import ObjectList from "./ObjectList.vue";
import ProgramCards from "./ProgramCards.vue";
import ProgramDetails from "./ProgramDetails.vue";
import { frameworkOwnerId, type ArchitectureLine } from "./architecture.ts";
import { chosenTab } from "./chosen-tab.ts";
import { firstTab, inPart, itemIn, itemOf, locationOf, pathOf, showsObject, type Location, type Part } from "./location.ts";
import type { HistoryPlace } from "./history.ts";
import type { Program } from "./programs.ts";
import { useArchitecture } from "./use-architecture.ts";
import { useObjectList } from "./use-object-list.ts";
import type { LinkGroup } from "./links.ts";
import { usePrograms } from "./use-programs.ts";
import { useObjects } from "./use-objects.ts";

/** The part and the selection, which are the web address, as `location.ts` reads them. */
const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const f1 = useF1();
const { rows, isLoaded } = useObjects();
const location = computed(() => locationOf(path));
const part = computed(() => location.value.part);
const showsDetails = ref(true);
// Also when the user has closed the panel, since an object is selected in order to see it.
watch(() => path, () => (showsDetails.value = true));

// The open tab is in the address, and changing it is no step for the back button.
watch(location, (now) => showsObject(now) && (chosenTab.value = now.tab ?? firstTab), { immediate: true });
watch(chosenTab, (tab) => {
  const here = pathOf({ ...location.value, tab });
  if (showsObject(location.value) && here !== path) changePath(here, { replaces: true });
});

/** Goes to a location, and opens the panel, also when it is there already, since the user then wants to see it again. */
function go(next: Location) {
  showsDetails.value = true;
  changePath(pathOf({ ...next, tab: chosenTab.value }));
}
const parts: readonly { value: Part; name: string }[] = [
  { value: "objects", name: "Objects" },
  { value: "programs", name: "Programs" },
  { value: "architecture", name: "Architecture" },
];
function setPart(next: Part) {
  go(inPart(location.value, next));
}
function select(id: string) {
  isListOpen.value = false;
  go({ part: "objects", selection: id });
}
function selectProgram(id: string) {
  go({ part: "programs", selection: id });
}
/** Opens the history of an output of the selected object, or changes what it shows. Without a place, it is closed. */
function showHistory(history: HistoryPlace | undefined) {
  if (history === undefined && location.value.history === undefined) return;
  changePath(pathOf({ ...location.value, history }));
}
/** Shows all objects of a list of links that was cut short, in the list of Objects. */
function showOnly(group: LinkGroup) {
  list.showOnly(group);
  if (part.value === "objects") isListOpen.value = true;
  else setPart("objects");
}
/** Opens Objects with what the owner owns, which is the filter on the owner. */
function showOwned(owner: string) {
  go({ part: "objects", ownedBy: owner });
}
const list = useObjectList(rows, appFrom(f1).groupBy);
// "Show what it owns" in Programs chooses the owner in the filters, so that the list shows exactly those objects.
watch(
  () => location.value.ownedBy,
  (owner) => owner !== undefined && list.showOwnedBy(owner),
  { immediate: true },
);

/** On a phone, where a panel covers the view, one sees either the list or the object. The frame uses the same limit. */
const narrow = matchMedia("(max-width: 700px)");
const isNarrow = ref(narrow.matches);
const narrowChanged = () => (isNarrow.value = narrow.matches);
narrow.addEventListener("change", narrowChanged);
onScopeDispose(() => narrow.removeEventListener("change", narrowChanged));
/** Only used on a phone. Otherwise the user opens and closes the panel, and the browser remembers it. */
const isListOpen = ref(true);
watch(
  () => location.value.selection,
  (selection) => (isListOpen.value = selection === undefined),
  { immediate: true },
);
const leftOpen = computed(() => (isNarrow.value && part.value === "objects" ? isListOpen.value : undefined));

const plural = (count: number) => (count === 1 ? "object" : "objects");

/** How many objects each owner has, from all objects, for the cards of Programs. */
const ownedCountOf = computed(() => {
  const counts = new Map<string, number>();
  for (const { ownerId } of rows.value) counts.set(ownerId, (counts.get(ownerId) ?? 0) + 1);
  return (name: string) => counts.get(name) ?? 0;
});
const showsDisconnected = ref(false);
const {
  groups: programGroups,
  history: trafficHistory,
  isLoaded: areProgramsLoaded,
} = usePrograms(
  computed(() => part.value === "programs" || part.value === "architecture"),
  showsDisconnected,
  ownedCountOf,
);
const allPrograms = computed<Program[]>(() => {
  const { plugins, browsers, devices } = programGroups.value;
  return [...plugins, ...browsers, ...devices];
});
const selectedProgram = computed<Program | undefined>(() => allPrograms.value.find(({ id }) => id === location.value.selection));

const architecture = useArchitecture(allPrograms, rows, ownedCountOf);
const selectedLine = computed<ArchitectureLine | undefined>(() => architecture.lineOf(location.value.selection));
const selectedObjectId = computed(() => itemIn(location.value));
/** F1 itself has no card in Programs, so only Architecture can show it. */
const isF1Selected = computed(() => part.value === "architecture" && location.value.selection === frameworkOwnerId);
/** Selects a program, a line or an object inside a program in Architecture, which keeps the part, so that the drawing stays as it is. */
function selectInArchitecture(id: string) {
  go({ part: "architecture", selection: id });
}
const rightTitle = computed(() => {
  // Its name is a headline in the panel already.
  if (selectedObjectId.value !== undefined) return undefined;
  if (selectedLine.value !== undefined) return `${architecture.nameOf(selectedLine.value.ownerId)} and ${architecture.nameOf(selectedLine.value.userId)}`;
  if (isF1Selected.value) return architecture.nameOf(frameworkOwnerId);
  return selectedProgram.value?.name;
});
</script>

<template>
  <ViewTemplate
    v-model:right-open="showsDetails"
    title="Explorer"
    :left-open="leftOpen"
    :right-title="rightTitle"
    :right-shows="part === 'objects' ? undefined : location.selection"
    :edge-to-edge="part === 'objects'"
    @update:left-open="(open) => (isListOpen = open)"
  >
    <template v-if="part === 'objects'" #left>
      <ObjectList :list="list" :is-loaded="isLoaded" :selected="location.selection" @select="select" />
    </template>
    <template v-if="isLoaded" #toolbar>
      <TabsControl :model-value="part" label="Part" :tabs="parts" @update:model-value="(next) => setPart(next as Part)" />
    </template>

    <template v-if="part === 'programs'">
      <ProgramCards
        :groups="programGroups"
        :selected="location.selection"
        :shows-disconnected="showsDisconnected"
        :history="trafficHistory"
        @select="selectProgram"
        @update:shows-disconnected="showsDisconnected = $event"
      />
    </template>
    <template v-else-if="part === 'architecture'">
      <!-- Not in the top bar, which has no room for them on a tablet. -->
      <div class="options" role="group" aria-label="What is drawn">
        <label><input v-model="architecture.showsF1" type="checkbox" /> Show F1 itself</label>
        <label><input v-model="architecture.showsRequests" type="checkbox" /> Show requests</label>
        <label><input v-model="showsDisconnected" type="checkbox" /> Show those that are not connected</label>
        <button type="button" @click="architecture.openAll">Expand all</button>
        <button type="button" :disabled="!architecture.hasOpen" @click="architecture.closeAll">Close all</button>
      </div>
      <p v-if="!areProgramsLoaded" class="note"><ProgressText text="Loading" /></p>
      <p v-else-if="architecture.nodes.length === 0 && architecture.apart.length === 0" class="note">Nothing is running.</p>
      <ArchitectureView
        v-else
        :architecture="architecture"
        :programs="allPrograms"
        :selected="location.selection"
        :selected-object-id="selectedObjectId"
        :panel-client-id="`client/${f1.name}`"
        @select="selectInArchitecture"
      />
    </template>
    <!-- It has a new scroll bar for each object, so that each is shown from its top. -->
    <div v-else-if="location.selection !== undefined" :key="location.selection" class="page">
      <ObjectDetails :id="location.selection" :rows="rows" :history="location.history" @change-history="showHistory" @select="select" @show-all="showOnly" @show-in-architecture="(id) => selectInArchitecture(itemOf(id))" @back="isListOpen = true" />
    </div>
    <div v-else class="page">
      <p>Choose an object in the list to see how it is and to control it. <button type="button" class="to-list" @click="isListOpen = true">Show the list</button></p>
    </div>

    <template v-if="part === 'architecture' && selectedObjectId !== undefined" #right>
      <ObjectDetails :key="selectedObjectId" :id="selectedObjectId" :rows="rows" :history="location.history" @change-history="showHistory" @select="select" @show-all="showOnly" @show-in-architecture="(id) => selectInArchitecture(itemOf(id))" />
    </template>
    <template v-else-if="part === 'architecture' && selectedLine !== undefined" #right>
      <LineDetails :line="selectedLine" :owner-name="architecture.nameOf(selectedLine.ownerId)" :user-name="architecture.nameOf(selectedLine.userId)" />
    </template>
    <template v-else-if="isF1Selected" #right>
      <div class="framework">
        <p>The core of F1. It owns the types, and the objects of plugins and clients.</p>
        <button type="button" @click="showOwned(frameworkOwnerId)">Show the {{ ownedCountOf(frameworkOwnerId) }} objects it owns in Objects</button>
      </div>
    </template>
    <template v-else-if="(part === 'programs' || part === 'architecture') && selectedProgram !== undefined" #right>
      <ProgramDetails :program="selectedProgram" @owned="showOwned" />
    </template>

    <template v-if="part === 'programs' && isLoaded" #footer>{{ rows.length }} {{ plural(rows.length) }}</template>
    <template v-else-if="part === 'objects' && isLoaded" #footer>
      {{ list.displayed.length === list.count ? list.count : `${list.displayed.length} of ${list.count}` }} {{ plural(list.count) }}
    </template>
  </ViewTemplate>
</template>

<style scoped>
/* The object has a scroll bar of its own, at the edge of the view. */
.page {
  box-sizing: border-box;
  height: 100%;
  overflow: auto;
  padding: calc(var(--f1-step) * 4) calc(var(--f1-step) * 5) calc(var(--f1-step) * 8);
}

.page > p {
  color: var(--f1-quiet);
  margin: 0;
}

.to-list {
  display: none;
}

@media (max-width: 700px) {
  .page {
    padding-inline: calc(var(--f1-step) * 3);
  }

  .to-list {
    display: inline-block;
  }
}

.note {
  color: var(--f1-quiet);
  margin: 0;
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.framework {
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.framework p {
  margin: 0 0 calc(var(--f1-step) * 3);
}

.options {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-step) calc(var(--f1-step) * 4);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4) 0;
}

.options label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 1.5);
}
</style>

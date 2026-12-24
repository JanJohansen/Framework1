<script setup lang="ts">
/**
 * The Explorer's parts: Objects, the list of every object that exists with the selected one beside it, Programs, the cards of what is
 * running, and Architecture, who uses whose objects. The part and what is selected are in the web address, see `location.ts`. In Objects
 * the filters and the search start empty each time the view is opened, so that a forgotten one cannot hide objects. The subscriptions of
 * Programs and Architecture are made only while one of them is open.
 */
import { computed, onScopeDispose, ref, watch } from "vue";
import { useF1, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import ArchitectureView from "./ArchitectureView.vue";
import LineDetails from "./LineDetails.vue";
import ObjectDetails from "./ObjectDetails.vue";
import ObjectList from "./ObjectList.vue";
import ProgramCards from "./ProgramCards.vue";
import ProgramDetails from "./ProgramDetails.vue";
import { architectureOf, layoutArchitecture, type ArchitectureLine } from "./architecture.ts";
import { locationOf, pathOf, type Part } from "./location.ts";
import type { HistoryPlace } from "./history.ts";
import type { Program } from "./programs.ts";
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

/** Chooses a part, and keeps what is selected, so that it stays selected when the part is changed. */
function setPart(next: Part) {
  // An object stays selected from one part to the other: Objects shows it as its ID, and Architecture as an item inside a program.
  const selection = location.value.selection;
  if (next === "objects" && selectedObjectId.value !== undefined) changePath(pathOf({ part: next, selection: selectedObjectId.value }));
  else if (next === "architecture" && part.value === "objects" && selection !== undefined) changePath(pathOf({ part: next, selection: `item:${selection}` }));
  else changePath(pathOf({ part: next, selection }));
}
function select(id: string) {
  // Also when it is selected already, since the user then wants to see it again.
  isListOpen.value = false;
  changePath(pathOf({ part: "objects", selection: id }));
}
function selectProgram(id: string) {
  changePath(pathOf({ part: "programs", selection: id }));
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
  changePath(pathOf({ part: "objects", ownedBy: owner }));
}
const list = useObjectList(rows);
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
const { groups: programGroups, history: trafficHistory } = usePrograms(
  computed(() => part.value === "programs" || part.value === "architecture"),
  showsDisconnected,
  ownedCountOf,
);
const allPrograms = computed<Program[]>(() => {
  const { plugins, browsers, devices } = programGroups.value;
  return [...plugins, ...browsers, ...devices];
});
const selectedProgram = computed<Program | undefined>(() => allPrograms.value.find(({ id }) => id === location.value.selection));

/** Architecture: F1 is an owner only when the user asks for it, since its objects are many and are not what the user came for. */
const showsF1 = ref(false);
/** Whether the green lines of what users ask for are drawn. They are on at first, since they are part of who uses what. */
const showsRequests = ref(true);
const ownerById = computed(() => new Map(rows.value.map(({ id, ownerId }) => [id, ownerId])));
/** The objects as the rules of what is inside a program need them. */
const objectFacts = computed(() => rows.value.map(({ id, ownerId, tags }) => ({ id, ownerId, tags })));
/** The programs that are open in Architecture, by node ID. A program is closed at first. */
const openIds = ref<ReadonlySet<string>>(new Set());
const architecture = computed(() =>
  architectureOf(
    allPrograms.value,
    (objectId) => ownerById.value.get(objectId) ?? objectId.split("/")[0]!,
    showsF1.value,
    ownedCountOf.value("f1"),
    objectFacts.value,
    openIds.value,
  ),
);
const layout = computed(() => layoutArchitecture(architecture.value.nodes, architecture.value.lines));
const selectedLine = computed<ArchitectureLine | undefined>(() => architecture.value.lines.find(({ id }) => id === location.value.selection));
/** An object inside a program is selected as `item:<object ID>`, so that the address names it. */
const selectedObjectId = computed(() => (location.value.selection?.startsWith("item:") ? location.value.selection.slice("item:".length) : undefined));
function nameOfProgram(id: string): string {
  return id === "f1" ? "F1 itself" : allPrograms.value.find((program) => program.id === id)?.name ?? id;
}
/** Selects a program, a line or an object inside a program in Architecture, which keeps the part, so that the drawing stays as it is. */
function selectInArchitecture(id: string) {
  changePath(pathOf({ part: "architecture", selection: id }));
}
/** Shows the object in Architecture, which changes the part and keeps the object selected. */
function showInArchitecture(objectId: string) {
  changePath(pathOf({ part: "architecture", selection: `item:${objectId}` }));
}
/** Opens a program that is closed, or closes one that is open. */
function toggleOpen(id: string) {
  const next = new Set(openIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  openIds.value = next;
}
function showAllInside() {
  openIds.value = new Set(architecture.value.nodes.filter(({ usedCount }) => usedCount > 0).map(({ id }) => id));
}
function closeAllInside() {
  openIds.value = new Set();
}
const rightTitle = computed(() => {
  if (selectedObjectId.value !== undefined) return rows.value.find(({ id }) => id === selectedObjectId.value)?.name ?? selectedObjectId.value;
  if (selectedLine.value !== undefined) return `${nameOfProgram(selectedLine.value.ownerId)} and ${nameOfProgram(selectedLine.value.userId)}`;
  return selectedProgram.value?.name;
});
</script>

<template>
  <ViewTemplate
    v-model:right-open="showsDetails"
    title="Explorer"
    :left-open="leftOpen"
    :left-title="part === 'objects' ? 'Objects' : undefined"
    :right-title="rightTitle"
    :edge-to-edge="part === 'objects'"
    @update:left-open="(open) => (isListOpen = open)"
  >
    <template v-if="part === 'objects'" #left>
      <ObjectList :list="list" :is-loaded="isLoaded" :selected="location.selection" @select="select" />
    </template>
    <template v-if="isLoaded" #toolbar>
      <div class="parts" role="group" aria-label="Part">
        <button type="button" :aria-pressed="part === 'objects'" :class="{ selected: part === 'objects' }" @click="setPart('objects')">Objects</button>
        <button type="button" :aria-pressed="part === 'programs'" :class="{ selected: part === 'programs' }" @click="setPart('programs')">Programs</button>
        <button type="button" :aria-pressed="part === 'architecture'" :class="{ selected: part === 'architecture' }" @click="setPart('architecture')">Architecture</button>
      </div>
    </template>

    <template v-if="part === 'programs'">
      <ProgramCards
        :groups="programGroups"
        :selected="location.selection"
        :shows-disconnected="showsDisconnected"
        :object-count="rows.length"
        :history="trafficHistory"
        @select="selectProgram"
        @update:shows-disconnected="showsDisconnected = $event"
      />
    </template>
    <template v-else-if="part === 'architecture'">
      <!-- Not in the top bar, which has no room for them on a tablet. -->
      <div class="options" role="group" aria-label="What is drawn">
        <label><input v-model="showsF1" type="checkbox" /> Show F1 itself</label>
        <label><input v-model="showsRequests" type="checkbox" /> Show requests</label>
        <label><input v-model="showsDisconnected" type="checkbox" /> Show those that are not connected</label>
        <button type="button" @click="showAllInside">Show what is inside</button>
        <button type="button" :disabled="openIds.size === 0" @click="closeAllInside">Close all</button>
      </div>
      <p v-if="architecture.nodes.length === 0 && architecture.apart.length === 0">Nothing is running.</p>
      <ArchitectureView
        v-else
        :layout="layout"
        :lines="architecture.lines"
        :apart="architecture.apart"
        :selected="location.selection"
        :shows-requests="showsRequests"
        :selected-object-id="selectedObjectId"
        :panel-client-id="`client/${f1.name}`"
        @select="selectInArchitecture"
        @toggle="toggleOpen"
      />
    </template>
    <!-- It has a new scroll bar for each object, so that each is shown from its top. -->
    <div v-else-if="location.selection !== undefined" :key="location.selection" class="page">
      <ObjectDetails :id="location.selection" :rows="rows" :history="location.history" @change-history="showHistory" @select="select" @show-all="showOnly" @show-in-architecture="showInArchitecture" @back="isListOpen = true" />
    </div>
    <div v-else class="page">
      <p>Choose an object in the list to see how it is and to control it. <button type="button" class="to-list" @click="isListOpen = true">Show the list</button></p>
    </div>

    <template v-if="part === 'architecture' && selectedObjectId !== undefined" #right>
      <ObjectDetails :key="selectedObjectId" :id="selectedObjectId" :rows="rows" :history="location.history" @change-history="showHistory" @select="select" @show-all="showOnly" @show-in-architecture="showInArchitecture" />
    </template>
    <template v-else-if="part === 'architecture' && selectedLine !== undefined" #right>
      <LineDetails :line="selectedLine" :owner-name="nameOfProgram(selectedLine.ownerId)" :user-name="nameOfProgram(selectedLine.userId)" />
    </template>
    <template v-else-if="(part === 'programs' || part === 'architecture') && selectedProgram !== undefined" #right>
      <ProgramDetails :program="selectedProgram" @owned="showOwned" />
    </template>

    <template v-if="part === 'objects' && isLoaded" #footer>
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
  padding: 1rem 1.25rem 2rem;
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
    padding-inline: 0.75rem;
  }

  .to-list {
    display: inline-block;
  }
}

.options {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 1rem;
  padding: 0.75rem 1rem 0;
}

.options label {
  align-items: center;
  display: flex;
  gap: 0.4rem;
}

.parts {
  display: flex;
  gap: 0.25rem;
}

.parts .selected {
  font-weight: 600;
}
</style>

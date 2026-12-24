<script setup lang="ts">
/**
 * The Explorer's parts: Objects, the table of every object that exists, Programs, the cards of what is running, and Architecture, who uses
 * whose objects. The part and what is selected are in the web address, see `location.ts`. In Objects the filters and the search start
 * empty each time the view is opened, so that a forgotten one cannot hide objects. The subscriptions of Programs and Architecture are
 * made only while one of them is open.
 */
import { computed, ref, watch } from "vue";
import { useF1, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import ArchitectureView from "./ArchitectureView.vue";
import LineDetails from "./LineDetails.vue";
import ObjectDetails from "./ObjectDetails.vue";
import ObjectFilters from "./ObjectFilters.vue";
import ObjectTable from "./ObjectTable.vue";
import ProgramCards from "./ProgramCards.vue";
import ProgramDetails from "./ProgramDetails.vue";
import { architectureOf, layoutArchitecture, type ArchitectureLine } from "./architecture.ts";
import { filterRows, groupsOf, type Query } from "./filters.ts";
import { locationOf, pathOf, type Part } from "./location.ts";
import type { LinkGroup } from "./links.ts";
import type { Program } from "./programs.ts";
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
const selectedName = computed(() => rows.value.find(({ id }) => id === location.value.selection)?.name ?? location.value.selection);

/** Chooses a part, and keeps what is selected, so that it stays selected when the part is changed. */
function setPart(next: Part) {
  // An object stays selected from one part to the other: Objects shows it as its ID, and Architecture as an item inside a program.
  const selection = location.value.selection;
  if (next === "objects" && selectedObjectId.value !== undefined) changePath(pathOf({ part: next, selection: selectedObjectId.value }));
  else if (next === "architecture" && part.value === "objects" && selection !== undefined) changePath(pathOf({ part: next, selection: `item:${selection}` }));
  else changePath(pathOf({ part: next, selection }));
}
function select(id: string) {
  changePath(pathOf({ part: "objects", selection: id }));
}
function selectProgram(id: string) {
  changePath(pathOf({ part: "programs", selection: id }));
}
/** Opens Objects with what the owner owns, which is the filter on the owner. */
function showOwned(owner: string) {
  changePath(pathOf({ part: "objects", ownedBy: owner }));
}
/**
 * The objects of a list of links that was shown in full, with the title of the list. While it is set, the table has only these
 * objects. The button above the table takes it away. It stays when the selection changes, so that the list is still there.
 */
const listed = ref<{ title: string; ids: ReadonlySet<string> }>();
function showAll({ title, ids }: LinkGroup) {
  listed.value = { title, ids: new Set(ids) };
}
const selection = ref<Record<string, string[]>>({});
const search = ref("");
// "Show what it owns" in Programs chooses the owner in the filters, so that the table shows exactly those objects.
watch(
  () => location.value.ownedBy,
  (owner) => {
    if (owner === undefined) return;
    selection.value = { owner: [owner] };
    listed.value = undefined;
  },
  { immediate: true },
);

/** The objects that the table, the groups and the search work on: all of them, or the ones of a list that was shown in full. */
const scope = computed(() => {
  const current = listed.value;
  return current === undefined ? rows.value : rows.value.filter(({ id }) => current.ids.has(id));
});
const query = computed<Query>(() => ({ selection: selection.value, search: search.value }));
const groups = computed(() => groupsOf(scope.value, query.value));
const shown = computed(() => filterRows(scope.value, query.value));
/** The table draws only the first rows, since drawing thousands on each keystroke would be slow. The user shows more with a button. */
const pageSize = 200;
const limit = ref(pageSize);
watch([query, listed], () => (limit.value = pageSize));
const displayed = computed(() => shown.value.slice(0, limit.value));
const isFiltered = computed(() => search.value.trim() !== "" || Object.values(selection.value).some((values) => values.length > 0));

/** Chooses a value of a group, or leaves it when it is chosen already. Values in a group are alternatives. */
function toggle(key: string, value: string) {
  const chosen = selection.value[key] ?? [];
  const next = chosen.includes(value) ? chosen.filter((other) => other !== value) : [...chosen, value];
  selection.value = { ...selection.value, [key]: next };
}

function clear() {
  selection.value = {};
  search.value = "";
}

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
  if (part.value === "objects") return location.value.selection === undefined ? undefined : selectedName.value;
  if (selectedObjectId.value !== undefined) return rows.value.find(({ id }) => id === selectedObjectId.value)?.name ?? selectedObjectId.value;
  if (selectedLine.value !== undefined) return `${nameOfProgram(selectedLine.value.ownerId)} and ${nameOfProgram(selectedLine.value.userId)}`;
  return selectedProgram.value?.name;
});
</script>

<template>
  <ViewTemplate
    v-model:right-open="showsDetails"
    title="Explorer"
    :left-title="part === 'objects' ? 'Filters' : undefined"
    :right-title="rightTitle"
  >
    <template v-if="part === 'objects' && isLoaded && groups.length > 0" #left>
      <ObjectFilters :groups="groups" @toggle="toggle" />
    </template>
    <template v-if="isLoaded" #toolbar>
      <div class="parts" role="group" aria-label="Part">
        <button type="button" :aria-pressed="part === 'objects'" :class="{ selected: part === 'objects' }" @click="setPart('objects')">Objects</button>
        <button type="button" :aria-pressed="part === 'programs'" :class="{ selected: part === 'programs' }" @click="setPart('programs')">Programs</button>
        <button type="button" :aria-pressed="part === 'architecture'" :class="{ selected: part === 'architecture' }" @click="setPart('architecture')">Architecture</button>
      </div>
      <template v-if="part === 'architecture'">
        <label><input v-model="showsF1" type="checkbox" /> Show F1 itself</label>
        <label><input v-model="showsRequests" type="checkbox" /> Show requests</label>
        <label><input v-model="showsDisconnected" type="checkbox" /> Show those that are not connected</label>
        <button type="button" @click="showAllInside">Show what is inside</button>
        <button type="button" :disabled="openIds.size === 0" @click="closeAllInside">Close all</button>
      </template>
      <template v-if="part === 'objects'">
        <input v-model="search" type="search" aria-label="Search objects" placeholder="Search by name, ID, type, tag or owner" />
        <button type="button" :disabled="!isFiltered" @click="clear">Clear filters</button>
      </template>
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
    <template v-else>
      <p v-if="!isLoaded">Loading …</p>
      <p v-else-if="scope.length === 0">There are no objects.</p>
      <p v-else-if="shown.length === 0">No object matches. <button type="button" class="quiet" @click="clear">Clear the filters</button></p>
      <template v-else>
        <p v-if="listed" class="listed">
          Showing the {{ listed.ids.size }} objects of “{{ listed.title }}”. <button type="button" class="quiet" @click="listed = undefined">Show all objects</button>
        </p>
        <ObjectTable :rows="displayed" :selected="location.selection" @select="select" />
        <p v-if="shown.length > displayed.length" class="more">
          <button type="button" @click="limit += pageSize">Show {{ Math.min(pageSize, shown.length - displayed.length) }} more</button>
        </p>
      </template>
    </template>

    <template v-if="part === 'objects' && location.selection !== undefined" #right>
      <ObjectDetails :key="location.selection" :id="location.selection" :rows="rows" @select="select" @show-all="showAll" @show-in-architecture="showInArchitecture" />
    </template>
    <template v-else-if="part === 'architecture' && selectedObjectId !== undefined" #right>
      <ObjectDetails :key="selectedObjectId" :id="selectedObjectId" :rows="rows" @select="select" @show-all="showAll" @show-in-architecture="showInArchitecture" />
    </template>
    <template v-else-if="part === 'architecture' && selectedLine !== undefined" #right>
      <LineDetails :line="selectedLine" :owner-name="nameOfProgram(selectedLine.ownerId)" :user-name="nameOfProgram(selectedLine.userId)" />
    </template>
    <template v-else-if="(part === 'programs' || part === 'architecture') && selectedProgram !== undefined" #right>
      <ProgramDetails :program="selectedProgram" @owned="showOwned" />
    </template>

    <template v-if="part === 'objects' && isLoaded" #footer>
      {{ displayed.length === scope.length ? scope.length : `${displayed.length} of ${scope.length}` }} {{ plural(scope.length) }}
    </template>
  </ViewTemplate>
</template>

<style scoped>
p {
  margin: 0;
  padding: 0.75rem 1rem;
}

.more {
  padding-inline: 1rem;
}

.listed {
  color: var(--f1-quiet);
}

.parts {
  display: flex;
  gap: 0.25rem;
}

.parts .selected {
  font-weight: 600;
}

input[type="search"] {
  flex: 1;
  max-width: 28rem;
  min-width: 0;
}
</style>

<script setup lang="ts">
/**
 * The view of the plugin: the tree of dashboards, and the one that is open. An administrator can edit it where there is room for that. The left panel then has what can be
 * added, and the right one what can be changed about the selected card. Which dashboard is open is in the web address, and also whether it fills the screen.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useF1, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import type { Card } from "../types/layout.ts";
import { pathOf, placeIn } from "./address.ts";
import BoardDetails from "./BoardDetails.vue";
import BoardGrid from "./BoardGrid.vue";
import CardDetails from "./CardDetails.vue";
import CardPicker from "./CardPicker.vue";
import DashboardTree from "./DashboardTree.vue";
import { useDraft } from "./drafts.ts";
import { addCard, changeCard, removeCard, type CardChange, type CardContent } from "./edit-layout.ts";
import HeadingDetails from "./HeadingDetails.vue";
import { useRemembered } from "./remembered.ts";
import { useBoards } from "./use-boards.ts";
import { messageOf } from "./use-object.ts";
import { useObjectList } from "./use-object-list.ts";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const f1 = useF1();
const boards = useBoards(f1);
const { isNarrow, isLoaded, mayChange } = boards;

const place = computed(() => placeIn(path));
const id = computed(() => place.value.board);
const board = computed(() => (id.value === undefined ? undefined : boards.byId.value.get(id.value)));
const mayEdit = computed(() => mayChange.value && !isNarrow.value);

/** Without one in the address, it is the one that was open last here, or else the first. */
const last = useRemembered<string>("last", "");
watch(board, (now) => now && (last.value = now.id), { immediate: true });
watch(
  [id, isLoaded],
  () => {
    if (id.value !== undefined || !isLoaded.value) return;
    const usual = boards.byId.value.has(last.value) ? last.value : boards.first.value;
    if (usual !== undefined) changePath(pathOf({ board: usual }), { replaces: true });
  },
  { immediate: true },
);

const showsList = useRemembered("shows-list", true);
/** On a phone, the list covers the dashboard, so it is only there when it is wanted, or when there is nothing else to see. */
const showsListOnNarrow = ref(false);
/** While one is edited, it has what can be added, which one always begins with. */
const showsPicker = ref(true);
const isLeftOpen = computed({
  get: () => (isEditing.value ? showsPicker.value : isNarrow.value ? showsListOnNarrow.value : showsList.value),
  set(open) {
    if (isEditing.value) showsPicker.value = open;
    else if (isNarrow.value) showsListOnNarrow.value = open;
    else showsList.value = open;
  },
});
function open(wanted: string) {
  changePath(pathOf({ board: wanted }));
  showsListOnNarrow.value = false;
}

const draft = useDraft(() => id.value, () => board.value?.layout);
const isEditing = computed(() => mayEdit.value && board.value !== undefined && draft.layout.value !== undefined && !isFull.value);
const layout = computed(() => (isEditing.value ? draft.layout.value! : board.value?.layout));
const selected = ref<string>();
const selectedCard = computed(() => layout.value?.cards.find(({ key }) => key === selected.value));
const problem = ref("");
const isSaving = ref(false);
watch(id, () => {
  selected.value = undefined;
  problem.value = "";
});

const objects = useObjectList(f1);
const nameOf = (card: Card) => (card.kind === "heading" ? card.text : (card.name ?? objects.nameOf(card.object)));

function edit() {
  selected.value = undefined;
  problem.value = "";
  showsPicker.value = true;
  // What was not finished the last time goes on, also after the page has been narrow for a while.
  if (draft.layout.value === undefined) draft.begin();
}
function make(made: string) {
  open(made);
  begins.value = made;
}
/** One that has just been made has nothing to look at yet, so it is edited as soon as it is here. */
const begins = ref<string>();
watch([begins, board], () => {
  if (begins.value === undefined || board.value?.id !== begins.value) return;
  begins.value = undefined;
  edit();
});
function add(content: CardContent, hasLook: boolean) {
  const { layout: changed, key } = addCard(draft.layout.value!, content, hasLook);
  draft.change(changed);
  selected.value = key;
}
const change = (what: CardChange) => draft.change(changeCard(draft.layout.value!, selected.value!, what));
function remove() {
  draft.change(removeCard(draft.layout.value!, selected.value!));
  selected.value = undefined;
}
function stopEditing(edited = id.value!) {
  draft.end(edited);
  problem.value = "";
}
async function save() {
  const edited = id.value!;
  problem.value = "";
  isSaving.value = true;
  try {
    if (draft.isChanged.value) await boards.save(edited, draft.layout.value!);
    stopEditing(edited);
  } catch (error) {
    problem.value = messageOf(error);
  } finally {
    isSaving.value = false;
  }
}
/** The browser asks before the page is closed with something that is not saved. */
const warn = (event: BeforeUnloadEvent) => isEditing.value && draft.isChanged.value && event.preventDefault();

const isFull = computed(() => place.value.isFull === true && board.value !== undefined);
/** The page changes at once. A browser can refuse to hide its own menus, such as when nobody has touched the page yet, and then they stay. */
function setFull(wanted: boolean) {
  changePath(pathOf({ ...place.value, isFull: wanted ? true : undefined }), { replaces: true });
  if (wanted) void document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) {
    isLeaving = true;
    void document.exitFullscreen().catch(() => (isLeaving = false));
  }
}
/** The page itself has asked the browser to leave the full screen, which the browser tells about later. By then, somebody may already want it again. */
let isLeaving = false;
function pressed(event: KeyboardEvent) {
  if (board.value === undefined || isEditing.value) return;
  if (event.key === "F11") {
    // The browser would otherwise hide only its own menus.
    event.preventDefault();
    if (!event.repeat) setFull(!isFull.value);
  } else if (event.key === "Escape" && isFull.value && !event.defaultPrevented) setFull(false);
}
/** Escape is not told to the page when the browser fills the screen, and neither is what the browser does by itself. */
function fullChanged() {
  if (document.fullscreenElement) return;
  if (!isLeaving && isFull.value) setFull(false);
  isLeaving = false;
}
onMounted(() => {
  addEventListener("keydown", pressed);
  addEventListener("beforeunload", warn);
  document.addEventListener("fullscreenchange", fullChanged);
});
onBeforeUnmount(() => {
  removeEventListener("keydown", pressed);
  removeEventListener("beforeunload", warn);
  document.removeEventListener("fullscreenchange", fullChanged);
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
});
</script>

<template>
  <ViewTemplate :title="board?.name ?? 'Dashboards'" :left-open="isLeftOpen" :left-title="isEditing ? 'Add to the dashboard' : undefined" :right-title="isEditing ? (selectedCard ? 'Card' : 'Dashboard') : undefined" :full-screen="isFull" @update:left-open="(open) => (isLeftOpen = open)">
    <template #left>
      <CardPicker v-if="isEditing" :objects="objects" @add="add" />
      <DashboardTree v-else :boards="boards" :selected="id" :may-edit="mayEdit" @open="open" @made="make" />
    </template>
    <template v-if="board" #toolbar>
      <template v-if="isEditing">
        <button type="button" class="primary" :disabled="isSaving" @click="save">Save</button>
        <button type="button" :disabled="isSaving" @click="stopEditing()">Cancel</button>
      </template>
      <template v-else>
        <button v-if="mayEdit" type="button" @click="edit">Edit</button>
        <button type="button" class="icon" aria-label="Full screen" title="Full screen (F11)" @click="setFull(true)">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" /></svg>
        </button>
      </template>
    </template>
    <div class="board" :class="{ full: isFull }">
      <div v-if="isFull" class="bar">
        <h1>{{ board!.name }}</h1>
        <span v-if="f1.connection !== 'connected'" role="status">No connection to F1. Trying again …</span>
        <button type="button" class="icon quiet" aria-label="Leave full screen" title="Leave full screen (F11)" @click="setFull(false)">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 2v4H2M14 6h-4V2M10 14v-4h4M2 10h4v4" /></svg>
        </button>
      </div>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <p v-if="isEditing && draft.isOvertaken.value" class="notice" role="status">Somebody else has changed this dashboard since you began. Save replaces it with yours, and Cancel shows theirs.</p>
      <p v-if="!isLoaded">Loading …</p>
      <p v-else-if="id !== undefined && !board">There is no such dashboard. It may have been removed.</p>
      <template v-else-if="!board">
        <p>{{ boards.first.value === undefined ? "There are no dashboards yet." : "Choose a dashboard in the list." }}</p>
        <button v-if="!isLeftOpen" type="button" class="primary" @click="isLeftOpen = true">Show the list</button>
      </template>
      <template v-else>
        <p v-if="layout!.cards.length === 0">{{ isEditing ? "Choose in the list at the left what the dashboard is to show." : "There is nothing on this dashboard yet." }}</p>
        <BoardGrid :key="board.id" v-model:selected="selected" :layout="layout!" :is-editing="isEditing" :name-of="nameOf" @change="draft.change" />
      </template>
    </div>
    <template v-if="isEditing" #right>
      <BoardDetails v-if="!selectedCard" :layout="layout!" @change="draft.change" />
      <HeadingDetails v-else-if="selectedCard.kind === 'heading'" :key="selectedCard.key" :card="selectedCard" @change="change" @remove="remove" />
      <CardDetails v-else :key="`${selectedCard.key} ${selectedCard.object}`" :card="selectedCard" @change="change" @remove="remove" />
    </template>
  </ViewTemplate>
</template>

<style scoped>
.board > p {
  color: var(--f1-quiet);
  margin: 0 0 0.75rem;
}

.board > .problem {
  color: var(--f1-bad);
}

.board > .notice {
  color: var(--f1-warning);
}

.icon {
  align-items: center;
  display: flex;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

.bar {
  align-items: center;
  display: flex;
  gap: 1rem;
  margin-bottom: 0.4rem;
}

h1 {
  font-size: 1.05rem;
  font-weight: 600;
  margin: 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bar span {
  color: var(--f1-warning);
}

.bar button {
  color: var(--f1-quiet);
  margin-left: auto;
}

/* The place of the button is always the same, and a dashboard for a small screen is in the middle of a large one. */
.full :deep(.grid) {
  margin-inline: auto;
}
</style>

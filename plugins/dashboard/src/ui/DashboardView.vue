<script setup lang="ts">
/**
 * The view of the plugin: the tree of dashboards, and the one that is open. An administrator can edit it where there is room for that. The left panel then has what can be
 * added, and the right one what can be changed about the selected card. Which dashboard is open is in the web address, and also whether it fills the screen.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { momentText } from "@f1/sdk";
import { Icon, IconButton, ProgressText, useF1, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import type { Card, CardContent } from "../types/layout.ts";
import { boardOfTarget } from "../types/page-link.ts";
import { pathOf, placeIn } from "./address.ts";
import BoardDetails from "./BoardDetails.vue";
import BoardGrid from "./BoardGrid.vue";
import { provideBoardInfo } from "./board-info.ts";
import CardDetails from "./CardDetails.vue";
import { provideCardHeights, provideCardParts } from "./card-parts.ts";
import CardPicker from "./CardPicker.vue";
import DashboardTree from "./DashboardTree.vue";
import { useDraft } from "./drafts.ts";
import { addCard, changeCard, fitCard, removeCard, rowsFor, usualSize, type CardChange, type NewLook } from "./edit-layout.ts";
import { aboutObject, sourceNames } from "./find-objects.ts";
import { itemKey, partsOfAll, rowsOfGroup, sectionsOf, titleOfGroup, type GroupSection } from "./group.ts";
import GroupDetails from "./GroupDetails.vue";
import HeadingDetails from "./HeadingDetails.vue";
import PageLinkDetails from "./PageLinkDetails.vue";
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
/** What is being edited can fill the screen too, to see how it will be. */
const layout = computed(() => (mayEdit.value && draft.layout.value !== undefined ? draft.layout.value : board.value?.layout));
const selected = ref<string>();
const selectedCard = computed(() => layout.value?.cards.find(({ key }) => key === selected.value));
const parts = provideCardParts();
const heights = provideCardHeights();
/** What the selected card is about. The panel has it in its headline, and where it belongs below that. */
const about = computed(() => {
  const card = selectedCard.value;
  if (!card) return { type: "Dashboard", text: "" };
  if (card.type === "heading") return { type: "Heading", text: "" };
  if (card.type === "page-link") return { type: "Page link", text: "" };
  if (card.type === "group") return { type: "Group", text: "" };
  const found = aboutObject(card.object, objects.all.value, objects.app.groupBy);
  return card.type === "value" ? { type: "Value", text: `Of ${found.text}` } : found;
});
const problem = ref("");
const isSaving = ref(false);
watch(id, () => {
  selected.value = undefined;
  added.value = undefined;
  problem.value = "";
});

const objects = useObjectList(f1);
const sourceOf = computed(() => sourceNames(objects.all.value));
function nameOf(card: Card): string {
  if (card.type === "heading") return card.text;
  if (card.type === "group") return titleOfGroup(card, objects.nameOf, sourceOf.value, objects.typeNames);
  if (card.type !== "page-link") return card.name ?? objects.nameOf(card.object);
  const linked = boardOfTarget(card.to);
  return card.name ?? (linked === undefined ? (card.to?.replace(/^https?:\/\//i, "") ?? "Page link") : objects.nameOf(linked));
}
const usualNameOf = (card: Card) => nameOf({ ...card, name: undefined } as Card);

/** What each group shows, by the key of its card. */
const groups = computed(() => new Map((layout.value?.cards ?? []).flatMap((card): [string, GroupSection[]][] => (card.type === "group" ? [[card.key, sectionsOf(card, objects.listed.value, objects.all.value)]] : []))));
/** Before the objects are here, a group is as high as the user has made it. */
const rowsNeeded = (card: Card) => (card.type === "group" && objects.isLoaded.value ? rowsOfGroup(card, groups.value.get(card.key) ?? []) : 0);
const partsOfGroup = computed(() => {
  const card = selectedCard.value;
  const shown = card?.type === "group" ? (groups.value.get(card.key) ?? []).flatMap((section) => section.objects) : [];
  return partsOfAll(shown.flatMap(({ id: object }) => parts.get(itemKey(card!.key, object)) ?? []));
});
provideBoardInfo({
  get isFull() {
    return isFull.value;
  },
  nameOf,
  exists: (object) => !objects.isLoaded.value || objects.has(object),
  sectionsOf: (card) => (objects.isLoaded.value ? groups.value.get(card.key) : undefined),
});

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
function add(content: CardContent, look?: NewLook) {
  const { layout: changed, key } = addCard(draft.layout.value!, content, look, rowsNeeded);
  draft.change(changed);
  selected.value = key;
  // One with a look has the size that its look says.
  added.value = content.type === "object" && look === undefined ? key : undefined;
}
/** Gives a card the height that all of it can be seen with. */
function fit(key: string, isNew = false) {
  const height = heights.get(key)?.();
  if (height !== undefined && draft.layout.value !== undefined) draft.change(fitCard(draft.layout.value, key, rowsFor(height), rowsNeeded, isNew));
}
/** One that has just been added gets the height that it needs, as soon as it is drawn with what is on it. */
const added = ref<string>();
watch(
  () => added.value !== undefined && heights.has(added.value),
  async (isDrawn) => {
    if (!isDrawn) return;
    const key = added.value!;
    added.value = undefined;
    await nextTick();
    fit(key, true);
  },
);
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
/** Decides about what an agent has changed. */
async function decide(decision: "bringBack" | "keepChange") {
  problem.value = "";
  try {
    await boards[decision](id.value!);
  } catch (error) {
    problem.value = messageOf(error);
  }
}
/** The browser asks before the page is closed with something that is not saved. */
const warn = (event: BeforeUnloadEvent) => mayEdit.value && draft.isChanged.value && event.preventDefault();

const isFull = computed(() => place.value.isFull === true && board.value !== undefined);
/** Only the page changes, and never the browser or the window that it is in, so it is the same everywhere: in a tab, in an app and inside another program. */
const setFull = (wanted: boolean) => changePath(pathOf({ ...place.value, isFull: wanted ? true : undefined }), { replaces: true });
/** In milliseconds. How long the button that leads back is seen after somebody has moved. */
const buttonTime = 3000;
const showsBack = ref(false);
let hiding: ReturnType<typeof setTimeout> | undefined;
function showBack() {
  if (!isFull.value) return;
  showsBack.value = true;
  clearTimeout(hiding);
  hiding = setTimeout(() => (showsBack.value = false), buttonTime);
}
watch(isFull, showBack, { immediate: true });
function pressed(event: KeyboardEvent) {
  if (board.value === undefined) return;
  if (event.key === "F11") {
    // The browser would otherwise fill the screen with itself.
    event.preventDefault();
    if (!event.repeat) setFull(!isFull.value);
  } else if (event.key === "Escape" && isFull.value && !event.defaultPrevented) setFull(false);
}
onMounted(() => {
  addEventListener("keydown", pressed);
  addEventListener("pointermove", showBack);
  addEventListener("pointerdown", showBack);
  addEventListener("beforeunload", warn);
});
onBeforeUnmount(() => {
  removeEventListener("keydown", pressed);
  removeEventListener("pointermove", showBack);
  removeEventListener("pointerdown", showBack);
  removeEventListener("beforeunload", warn);
  clearTimeout(hiding);
});
</script>

<template>
  <ViewTemplate :title="board?.name ?? 'Dashboards'" :left-open="isLeftOpen" :left-title="isEditing ? 'Add to the dashboard' : undefined" :right-title="isEditing ? about.type : undefined" :right-shows="isEditing ? selectedCard?.key : undefined" edge-to-edge :full-screen="isFull" @update:left-open="(open) => (isLeftOpen = open)">
    <template #left>
      <CardPicker v-if="isEditing" :objects="objects" @add="add" @add-group="(find) => add({ type: 'group', find, each: usualSize({ type: 'object', object: '' }, layout!) })" />
      <DashboardTree v-else :boards="boards" :selected="id" :may-edit="mayEdit" @open="open" @made="make" />
    </template>
    <template v-if="board" #toolbar>
      <template v-if="isEditing">
        <button type="button" class="primary" :disabled="isSaving" @click="save">Save</button>
        <button type="button" :disabled="isSaving" @click="stopEditing()">Cancel</button>
      </template>
      <button v-else-if="mayEdit" type="button" @click="edit"><Icon name="rename" />Edit</button>
      <IconButton icon="expand" label="Show only the dashboard" title="Show only the dashboard (F11)" @click="setFull(true)" />
    </template>
    <div class="board">
      <template v-if="isFull">
        <span v-if="f1.connection !== 'connected'" class="lost" role="status">No connection to F1. <ProgressText text="Reconnecting" /></span>
        <button type="button" class="icon back" :class="{ hidden: !showsBack }" aria-label="Show everything again" title="Show everything again (F11)" @click="setFull(false)">
          <Icon name="collapse" />
        </button>
      </template>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <p v-if="isEditing && draft.isOvertaken.value" class="notice" role="status">Somebody else has changed this dashboard since you began. Save replaces it with yours, and Cancel shows theirs.</p>
      <div v-if="board?.changedByAgent !== undefined && mayChange && !isEditing && !isFull" class="notice by-agent" role="status">
        <span>An agent changed this dashboard {{ momentText(board.changedByAgent, "minutes") }}.</span>
        <button type="button" @click="decide('keepChange')">Keep it</button>
        <button type="button" @click="decide('bringBack')">Restore the previous version</button>
      </div>
      <p v-if="!isLoaded"><ProgressText text="Loading" /></p>
      <p v-else-if="id !== undefined && !board">There is no such dashboard. It may have been removed.</p>
      <template v-else-if="!board">
        <p>{{ boards.first.value === undefined ? (mayEdit ? "There are no dashboards yet. Make the first with “New dashboard” in the list at the left." : "There are no dashboards yet. An administrator can make them.") : "Choose a dashboard in the list." }}</p>
        <button v-if="!isLeftOpen" type="button" class="primary" @click="isLeftOpen = true">Show the list</button>
      </template>
      <template v-else>
        <p v-if="layout!.cards.length === 0">{{ isEditing ? "Choose in the list at the left what the dashboard is to show." : (mayEdit ? "There is nothing on this dashboard yet. Press Edit to choose what it is to show." : "There is nothing on this dashboard yet.") }}</p>
        <BoardGrid :key="board.id" v-model:selected="selected" :layout="layout!" :is-editing="isEditing" :name-of="nameOf" :needed="rowsNeeded" @change="draft.change" />
      </template>
    </div>
    <template v-if="isEditing" #right>
      <BoardDetails v-if="!selectedCard" :layout="layout!" @change="draft.change" />
      <HeadingDetails v-else-if="selectedCard.type === 'heading'" :key="selectedCard.key" :card="selectedCard" @change="change" @remove="remove" />
      <PageLinkDetails v-else-if="selectedCard.type === 'page-link'" :key="`link ${selectedCard.key}`" :card="selectedCard" :boards="[...boards.byId.value.values()]" :usual-name="usualNameOf(selectedCard)" @change="change" @remove="remove" />
      <GroupDetails v-else-if="selectedCard.type === 'group'" :key="`group ${selectedCard.key}`" :card="selectedCard" :objects="objects" :usual-name="usualNameOf(selectedCard)" :parts="partsOfGroup" @change="change" @remove="remove" />
      <CardDetails v-else :key="`${selectedCard.key} ${selectedCard.object}`" :card="selectedCard" :about="about.text" :parts="parts.get(selectedCard.key)" :can-be-fitted="heights.has(selectedCard.key)" @fit="fit(selectedCard.key)" @change="change" @remove="remove" />
    </template>
  </ViewTemplate>
</template>

<style scoped>
/* The dashboard has edges of its own, which are larger or smaller with the rest of it. */
.board {
  align-items: flex-start;
  display: flex;
  flex-direction: column;
  height: 100%;
}

.board > :deep(.outside) {
  align-self: stretch;
}

.board > p {
  color: var(--f1-quiet);
  margin: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.board > .primary {
  margin: 0 calc(var(--f1-step) * 4);
}

.board > .notice {
  color: var(--f1-warning);
}

.by-agent {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
  margin: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.icon {
  align-items: center;
  display: flex;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0;
}

/* Over the cards, since only they have room of their own. */
.back,
.lost {
  box-shadow: var(--f1-shadow-menu);
  position: fixed;
  top: 0.75rem;
  z-index: 2;
}

.back {
  height: var(--f1-control);
  right: 0.75rem;
  transition: opacity 0.3s;
}

/* It is still there for the keyboard. */
.back.hidden:not(:focus-visible) {
  opacity: 0;
  pointer-events: none;
}

.lost {
  background: var(--f1-raised);
  border-radius: var(--f1-radius);
  color: var(--f1-warning);
  left: 50%;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3.5);
  translate: -50%;
}
</style>

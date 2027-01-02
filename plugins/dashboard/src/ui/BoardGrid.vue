<script setup lang="ts">
/**
 * The cards of a dashboard in their grid. All of it is drawn at the size of its aspect ratio, and then made larger or smaller until it fills the width. When that would make it far too
 * small, the cards are placed again in the order that they are read, and on a phone below each other.
 *
 * While the dashboard is edited, the cards cannot be used. One is selected with a click, moved by dragging it and resized by its corner, or with the arrow keys, and with Alt
 * for the size. The others are always where they would be if the card was let go where it is. The dashboard is then a sheet in its aspect ratio, with a line where the screen ends.
 *
 * A group is as high as it needs to be, and the cards below it make room. Their places are those that are seen here, and `edit-layout.ts` turns them into those that are saved.
 */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { edge, aspectRatioOf, titleOf } from "../types/aspect-ratio.ts";
import { gap, inOrder, laidOut, rowHeight, rowStep, stepsBefore, type Box } from "../types/grid.ts";
import type { Card, Layout } from "../types/layout.ts";
import BoardCard from "./BoardCard.vue";
import { moveCard, removeCard } from "./edit-layout.ts";
import { fittingFor, fittingToEdit, heightWith } from "./fitting.ts";
import { grown, type RowsNeeded } from "./growing.ts";

const { layout, isEditing, nameOf, needed } = defineProps<{ layout: Layout; isEditing: boolean; /** What a card is called, for somebody who cannot see it. */ nameOf: (card: Card) => string; /** How many rows a card needs at least. */ needed: RowsNeeded<Card> }>();
const emit = defineEmits<{ change: [layout: Layout] }>();
const selected = defineModel<string>("selected");

const frame = useTemplateRef("frame");
const outside = useTemplateRef("outside");
const scroller = useTemplateRef("scroller");
/** All the room that there is, which stays the same when a scroll bar comes. */
const room = ref({ width: 0, height: 0 });
/** The width without the scroll bar. */
const innerWidth = ref(0);
const observer = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries) {
    if (target === outside.value) room.value = { width: contentRect.width, height: contentRect.height };
    else innerWidth.value = contentRect.width;
  }
});
onMounted(() => [outside.value!, scroller.value!].forEach((element) => observer.observe(element)));
onBeforeUnmount(() => observer.disconnect());

const aspectRatio = computed(() => aspectRatioOf(layout));
/** What is seen around the sheet in the editor, in pixels. */
const margin = 16;
/** What the name of the aspect ratio needs below the sheet. */
const nameHeight = 28;
const fitting = computed(() => {
  if (isEditing) return fittingToEdit(aspectRatio.value, { width: innerWidth.value - 2 * margin, height: room.value.height - margin - nameHeight });
  // Whether the cards are placed again must not depend on the scroll bar, since that could take it away again, and so on for ever.
  const inAll = fittingFor(aspectRatio.value, room.value.width);
  return inAll.isPlacedAgain ? { ...inAll, width: innerWidth.value } : { ...inAll, scale: innerWidth.value / aspectRatio.value.width };
});
const columns = computed(() => fitting.value.columns);
const isStacked = computed(() => fitting.value.isStacked);
/** The width of the grid itself, before it is made larger or smaller. */
const width = computed(() => fitting.value.width - 2 * edge);
const cards = computed(() => {
  if (isStacked.value) return inOrder(layout.cards);
  if (columns.value === layout.columns) return grown(layout.cards, needed, columns.value);
  const narrower = layout.cards.map((card) => ({ ...card, width: Math.min(card.width, columns.value) }));
  return laidOut(narrower.map((card) => ({ ...card, height: Math.max(card.height, needed(card)) })), columns.value);
});

const columnWidth = computed(() => (width.value - (columns.value - 1) * gap) / columns.value);
const sizeOf = (count: number, each: number) => count * each + (count - 1) * gap;
function styleOf({ x, y, width: across, height }: Box) {
  // A card with a device is as high as it needs to be when nothing is beside it.
  if (isStacked.value) return { "--height": `${sizeOf(height, rowHeight)}px` };
  return { left: `${x * (columnWidth.value + gap)}px`, top: `${y * rowStep}px`, width: `${sizeOf(across, columnWidth.value)}px`, height: `${sizeOf(height, rowHeight)}px` };
}
/** There is always somewhere to put a card below the others. */
const emptyRows = 16;
/** How high all of it is, with the edges, before it is made larger or smaller. Cards that are below each other are as high as they need to be, so nobody knows it then. */
const height = computed(() => {
  if (isStacked.value) return undefined;
  const bottom = sizeOf(Math.max(1, ...cards.value.map((card) => card.y + card.height)), rowHeight);
  return isEditing ? Math.max(bottom, aspectRatio.value.height) + emptyRows * rowStep : heightWith(bottom, aspectRatio.value);
});
/** Rounded down, since a part of a pixel would be enough for a scroll bar. */
const sizeSeen = computed(() => ({ width: `${fitting.value.width * fitting.value.scale}px`, ...(height.value !== undefined && { height: `${Math.floor(height.value * fitting.value.scale)}px` }) }));
/** It is decided here and not by the browser, since the scroll bar makes the dashboard narrower and so lower, which could take the scroll bar away again, and so on for ever. */
const scrolls = computed(() => {
  if (isStacked.value) return "auto";
  // There is always room below the sheet.
  if (isEditing) return "scroll";
  const scale = fitting.value.isPlacedAgain ? 1 : room.value.width / aspectRatio.value.width;
  return Math.floor(height.value! * scale) > room.value.height ? "scroll" : "hidden";
});

interface Drag {
  readonly key: string;
  readonly isResizing: boolean;
  /** Where it began, in the pixels of the grid before it is made larger or smaller. The grid can have been scrolled since. */
  readonly from: { readonly x: number; readonly y: number };
  readonly box: Box;
  /** The layout from before, so that cards that were pushed come back when the card is moved away again. */
  readonly before: Layout;
}
const drag = ref<Drag>();
function placeOf(event: PointerEvent) {
  const { left, top } = frame.value!.getBoundingClientRect();
  const { scale } = fitting.value;
  return { x: (event.clientX - left) / scale, y: (event.clientY - top) / scale };
}
function begin(event: PointerEvent, card: Card) {
  if (!isEditing || event.button !== 0) return;
  // A finger scrolls the page until it has selected the card.
  const canDrag = event.pointerType !== "touch" || selected.value === card.key;
  selected.value = card.key;
  if (!canDrag) return;
  const isResizing = (event.target as Element).closest(".corner") !== null;
  drag.value = { key: card.key, isResizing, from: placeOf(event), box: card, before: layout };
  (event.currentTarget as Element).setPointerCapture(event.pointerId);
}
function move(event: PointerEvent) {
  if (!drag.value) return;
  const { key, isResizing, from, box, before } = drag.value;
  const place = placeOf(event);
  const [across, down] = [Math.round((place.x - from.x) / (columnWidth.value + gap)), Math.round((place.y - from.y) / rowStep)];
  const wanted = isResizing ? { ...box, width: box.width + across, height: box.height + down } : { ...box, x: box.x + across, y: box.y + down };
  emit("change", moveCard(before, key, wanted, needed));
}
function cancelDrag() {
  if (drag.value) emit("change", drag.value.before);
  drag.value = undefined;
}

const steps: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function press(event: KeyboardEvent, card: Card) {
  if (!isEditing) return;
  const step = steps[event.key];
  if (step) {
    const [across, down] = step;
    emit("change", moveCard(layout, card.key, event.altKey ? { ...card, width: card.width + across, height: card.height + down } : { ...card, x: card.x + across, y: card.y + down }, needed));
  } else if (event.key === "Delete") {
    selected.value = undefined;
    emit("change", removeCard(layout, card.key));
  } else if (event.key === "Escape") {
    if (drag.value) cancelDrag();
    else selected.value = undefined;
  } else if (event.key === "Enter" || event.key === " ") selected.value = card.key;
  else return;
  // Alt and an arrow key would go to the page before.
  event.preventDefault();
}
</script>

<template>
  <div ref="outside" class="outside">
    <div ref="scroller" class="scroller" :class="{ 'around-sheet': isEditing }" :style="{ overflowY: scrolls, '--margin': `${margin}px` }" @pointerdown.self="selected = undefined">
      <div class="size-seen" :style="sizeSeen">
        <div class="sheet" :style="{ width: `${fitting.width}px`, height: height === undefined ? undefined : `${height}px`, padding: `${edge}px`, '--scale': fitting.scale, scale: fitting.scale === 1 ? undefined : fitting.scale }">
          <div v-if="isEditing" class="first-screen" :style="{ height: `${aspectRatio.height}px` }"></div>
          <div
            ref="frame"
            class="grid"
            :class="{ editing: isEditing, stacked: isStacked, dragging: drag }"
            :style="{ '--column': `${columnWidth + gap}px`, '--row': `${rowStep}px`, '--gap': `${gap}px`, '--drawn': stepsBefore }"
            @pointerdown.self="selected = undefined"
          >
            <template v-if="innerWidth > 0">
              <div
                v-for="card in cards"
                :key="card.key"
                class="place"
                :class="[card.type, { selected: isEditing && selected === card.key }]"
                :style="styleOf(card)"
                :data-card="card.key"
                :role="isEditing ? 'button' : undefined"
                :tabindex="isEditing ? 0 : undefined"
                :aria-label="isEditing ? `Card ${nameOf(card)}` : undefined"
                :aria-pressed="isEditing ? selected === card.key : undefined"
                @pointerdown="(event) => begin(event, card)"
                @pointermove="move"
                @pointerup="drag = undefined"
                @pointercancel="cancelDrag"
                @keydown="(event) => press(event, card)"
              >
                <div class="content" :inert="isEditing"><BoardCard :card="card" :columns="isStacked ? columns : card.width" :is-stacked="isStacked" /></div>
                <span v-if="isEditing" class="corner" title="Drag to change the size"></span>
              </div>
            </template>
          </div>
          <div v-if="isEditing" class="end" :style="{ top: `${aspectRatio.height}px` }"><span>{{ titleOf(aspectRatio) }}</span></div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.outside {
  flex: 1;
  min-height: 0;
  position: relative;
}

.scroller {
  inset: 0;
  overflow-x: hidden;
  position: absolute;
}

/* What is around it is darker than the sheet in the editor, so that one sees the aspect ratio. */
.around-sheet {
  background: var(--f1-frame);
}

.around-sheet .size-seen {
  margin: var(--margin) auto 0;
}

.sheet {
  box-sizing: border-box;
  position: relative;
  transform-origin: 0 0;
}

.first-screen {
  background: var(--f1-surface);
  border-radius: 0.25rem;
  box-shadow: 0 0 0 calc(1px / var(--scale)) var(--f1-border);
  inset: 0 0 auto;
  position: absolute;
}

.grid {
  height: 100%;
  position: relative;
}

.place {
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-card-radius);
  box-sizing: border-box;
  position: absolute;
}

.heading {
  background: none;
  border-color: transparent;
}

/* What is in it has boxes of its own, which are in line with the other cards. */
.group {
  background: none;
  border: none;
}

.content {
  border-radius: inherit;
  height: 100%;
}

/* What is on a card can see how high it is. On a phone, most of them are as high as what is on them. */
.grid:not(.stacked) .content,
.stacked .page-link .content,
.stacked .object:has(.own) .content {
  container: card / size;
}

/* A card is as high as somebody has made it, so what is on it has the same size on a screen that is touched. It would otherwise not have room for its last row. */
.grid:not(.stacked) .content {
  --f1-control: 2rem;
}

.stacked {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
}

.stacked .place {
  height: var(--height);
  position: relative;
}

.stacked .object {
  height: auto;
  min-height: 4rem;
}

.stacked .group {
  height: auto;
}

/* What a plugin draws needs to know how much room it has. */
.stacked .object:has(.own) {
  height: var(--height);
}

/* Only every fourth step has a line, since all of them would be a grey area. What one edits with, such as these, has the same size whatever that of the sheet is. */
.editing {
  --line: calc(1px / var(--scale));
  background-image: linear-gradient(var(--f1-line) var(--line), transparent var(--line)), linear-gradient(90deg, var(--f1-line) var(--line), transparent var(--line));
  background-position: calc(var(--gap) / -2) calc(var(--gap) / -2);
  background-size: calc(var(--column) * var(--drawn)) calc(var(--row) * var(--drawn));
}

/* Where the screen ends. It is over the cards, since a full dashboard would otherwise hide it. */
.end {
  border-top: calc(2px / var(--scale)) dashed var(--f1-border);
  left: 0;
  pointer-events: none;
  position: absolute;
  right: 0;
  z-index: 2;
}

.end span {
  background: var(--f1-surface);
  border-radius: 0.25rem;
  color: var(--f1-quiet);
  font-size: calc(0.75rem / var(--scale));
  padding: 0 0.35em;
  position: absolute;
  right: 0.35em;
  top: 0.2em;
  white-space: nowrap;
}

.editing .place {
  cursor: move;
  transition: left 0.12s, top 0.12s, width 0.12s, height 0.12s;
  user-select: none;
}

.editing .heading {
  background: color-mix(in srgb, var(--f1-surface) 70%, transparent);
  border: 1px dashed var(--f1-border);
}

.editing .group {
  outline: 1px dashed var(--f1-border);
  outline-offset: 3px;
}

.selected,
.selected.heading {
  border-color: var(--f1-accent);
  box-shadow: 0 0 0 calc(1px / var(--scale)) var(--f1-accent);
  touch-action: none;
  z-index: 1;
}

.selected.group {
  box-shadow: none;
  outline: 2px solid var(--f1-accent);
}

.place:focus-visible {
  outline-offset: 2px;
}

.corner {
  bottom: 0;
  cursor: nwse-resize;
  height: calc(1.4rem / var(--scale));
  /* The rest of a small card is what one moves it by. */
  max-height: 50%;
  max-width: 50%;
  position: absolute;
  right: 0;
  width: calc(1.4rem / var(--scale));
}

.corner::after {
  border: solid var(--f1-border);
  border-width: 0 2px 2px 0;
  bottom: 0.3rem;
  content: "";
  height: 0.5rem;
  position: absolute;
  right: 0.3rem;
  width: 0.5rem;
}

.selected .corner::after {
  border-color: var(--f1-accent);
}

@media (pointer: coarse) {
  .corner {
    height: calc(2.75rem / var(--scale));
    width: calc(2.75rem / var(--scale));
  }
}

@media (prefers-reduced-motion: reduce) {
  .editing .place {
    transition: none;
  }
}
</style>

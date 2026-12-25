<script setup lang="ts">
/**
 * Where the flow is drawn. The background is dragged to move the view, and the wheel or two fingers zoom. Nodes are dragged to move them, by their edges to
 * change their size, and with Shift the background selects what it is dragged over. A link is drawn from a port to another one, by dragging or with a click on each.
 */
import { computed, onMounted, onScopeDispose, ref, useTemplateRef, watch } from "vue";
import type { DrawnEnd } from "../types/drawing.ts";
import FlowLink from "./FlowLink.vue";
import FlowNode from "./FlowNode.vue";
import { boxBetween, curveBetween, overlaps, toDrawing, zoomed, zoomStep, type Box, type Camera, type Place } from "./geometry.ts";
import { grid, type NewNode } from "./edit-drawing.ts";
import { placeOfPort, type PortView } from "./node-view.ts";
import { keyOf, type Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();
const { camera, linking, drawing, views, selection } = editor;
const canvas = useTemplateRef("canvas");

/** What the pointer does until it is let go. Places without a word about it are in the window. */
type Action =
  | { do: "pan"; start: Place; camera: Camera; hasMoved: boolean; clears: boolean; /** What was pressed can also be clicked, so the pointer is not taken before it moves. */ isOnButton: boolean }
  | { do: "move"; start: Place; hasMoved: boolean }
  | { do: "resize"; start: Place; hasMoved: boolean; node: string; edge: string; size: Pick<Box, "width" | "height"> }
  | { do: "select"; start: Place; end: Place; before: ReadonlySet<string> }
  | { do: "link"; start: Place; hasMoved: boolean };
const action = ref<Action>();
/** The fingers on the drawing. Two of them zoom. */
const pointers = new Map<number, Place>();
/** In pixels. Less than this is a click with an unsteady hand. */
const steady = 4;
/** What keeps the pointer for itself in the look of a node, since it is used by dragging or by writing in it. */
const ownPointer = "input, textarea, select, [data-own-pointer]";
/** In pixels. How near a port the pointer has to be, for the port to be meant. */
const near = 24;

const placeOf = (event: { clientX: number; clientY: number }): Place => {
  const { left, top } = canvas.value!.getBoundingClientRect();
  return { x: event.clientX - left, y: event.clientY - top };
};
const hasLeft = (start: Place, { x, y }: Place) => Math.hypot(x - start.x, y - start.y) > steady;
const closest = (event: PointerEvent, name: string): HTMLElement | undefined => (event.target as Element).closest<HTMLElement>(`[data-${name}]`) ?? undefined;

const resizing = new ResizeObserver(([entry]) => {
  const before = editor.windowSize.value;
  const { width, height } = entry!.contentRect;
  editor.windowSize.value = { width, height };
  if (before.width === 0) return showAtFirst();
  // What is in the middle stays there, such as when a phone is turned.
  const { x, y, zoom } = camera.value;
  camera.value = { x: x + (width - before.width) / 2, y: y + (height - before.height) / 2, zoom };
});
onMounted(() => {
  resizing.observe(canvas.value!);
  window.addEventListener("keydown", key);
});
onScopeDispose(() => {
  resizing.disconnect();
  window.removeEventListener("keydown", key);
});
/** Shows everything as soon as it is known what there is and how large the window is. */
let hasBeenShown = false;
function showAtFirst() {
  if (hasBeenShown || !editor.isLoaded.value || editor.windowSize.value.width === 0) return;
  hasBeenShown = true;
  editor.showAll();
}
watch(editor.isLoaded, showAtFirst, { immediate: true });

function begin(event: PointerEvent) {
  if (event.button > 1) return;
  const place = placeOf(event);
  pointers.set(event.pointerId, place);
  if (pointers.size > 1) {
    editor.drag();
    action.value = undefined;
    return;
  }
  // So that the keys work on what was clicked.
  canvas.value!.focus({ preventScroll: true });
  const port = closest(event, "port");
  if (port && editor.canEdit.value && event.button === 0) return beginLink({ node: closest(event, "node")!.dataset.node!, port: port.dataset.port! }, place, event);
  // A click near a port that lights up means that port.
  if (linking.value?.target) editor.link(linking.value.end, linking.value.target);
  linking.value = undefined;
  const edge = closest(event, "resize");
  const pressed = event.target as Element;
  /** Something that a look shows, which can be a button of its own. Those of the frame, such as "10 more", only do what they say. */
  const isOnButton = pressed.closest("button") !== null;
  if (isOnButton && !pressed.closest("[data-look]")) return;
  if (edge && event.button === 0) {
    const id = closest(event, "node")!.dataset.node!;
    const { width, height } = views.value.get(id)!;
    editor.select([id]);
    action.value = { do: "resize", start: place, hasMoved: false, node: id, edge: edge.dataset.resize!, size: { width, height } };
    return;
  }
  const part = closest(event, "node")?.dataset.node ?? closest(event, "link")?.dataset.link;
  if (part !== undefined && event.button === 0) {
    const adds = event.shiftKey || event.ctrlKey || event.metaKey;
    if (adds) editor.select(selection.value.has(part) ? [...selection.value].filter((id) => id !== part) : [...selection.value, part]);
    else if (!selection.value.has(part)) editor.select([part]);
    if (pressed.closest(ownPointer)) return;
    // Someone who can only look moves the view instead, wherever the finger is.
    if (editor.canEdit.value) action.value = { do: "move", start: place, hasMoved: false };
    else action.value = { do: "pan", start: place, camera: camera.value, hasMoved: false, clears: false, isOnButton };
  } else if (event.shiftKey && event.button === 0) action.value = { do: "select", start: place, end: place, before: selection.value };
  else action.value = { do: "pan", start: place, camera: camera.value, hasMoved: false, clears: true, isOnButton };
  // The click would otherwise be one on the drawing, and not on the button.
  if (!isOnButton) canvas.value!.setPointerCapture(event.pointerId);
}

/** Begins a link at the port, or ends the one that was begun with a click. */
function beginLink(end: DrawnEnd, place: Place, event?: PointerEvent) {
  if (linking.value && keyOf(linking.value.end) !== keyOf(end)) {
    // One that does not match says why, and the user can choose another.
    if (editor.whyNot(linking.value.end, end) !== undefined) return;
    editor.link(linking.value.end, end);
    linking.value = undefined;
    return;
  }
  if (linking.value) return void (linking.value = undefined);
  const view = views.value.get(end.node)!;
  const port = [...view.inputs, ...view.outputs].find(({ address }) => address === end.port)!;
  linking.value = { end, side: port.side, portType: port.portType, pointer: placeOfPort(view, end.port)! };
  if (!event) return;
  action.value = { do: "link", start: place, hasMoved: false };
  canvas.value!.setPointerCapture(event.pointerId);
}

function move(event: PointerEvent) {
  const place = placeOf(event);
  const before = pointers.get(event.pointerId);
  if (before && pointers.size === 2) {
    const [first, second] = [...pointers.entries()].map(([id, at]) => (id === event.pointerId ? [before, place] : [at, at])) as [[Place, Place], [Place, Place]];
    pinch([first[0], second[0]], [first[1], second[1]]);
  }
  if (before) pointers.set(event.pointerId, place);
  const now = action.value;
  if (linking.value && (!now || now.do === "link")) {
    if (now && hasLeft(now.start, place)) now.hasMoved = true;
    return aim(place, event);
  }
  if (now?.do === "pan") {
    if (!now.hasMoved && !hasLeft(now.start, place)) return;
    if (!now.hasMoved) canvas.value!.setPointerCapture(event.pointerId);
    now.hasMoved = true;
    camera.value = { ...now.camera, x: now.camera.x + place.x - now.start.x, y: now.camera.y + place.y - now.start.y };
  } else if (now?.do === "move") {
    const { zoom } = camera.value;
    if (!now.hasMoved && !hasLeft(now.start, place)) return;
    if (!now.hasMoved) canvas.value!.setPointerCapture(event.pointerId);
    now.hasMoved = true;
    editor.drag({ x: (place.x - now.start.x) / zoom, y: (place.y - now.start.y) / zoom });
  } else if (now?.do === "resize") {
    if (!now.hasMoved && !hasLeft(now.start, place)) return;
    // Not before, since a double click would then be one on the drawing.
    if (!now.hasMoved) canvas.value!.setPointerCapture(event.pointerId);
    now.hasMoved = true;
    editor.resize(now.node, sizeAt(now, place), true);
  } else if (now?.do === "select") {
    now.end = place;
    const box = boxBetween(toDrawing(camera.value, now.start), toDrawing(camera.value, place));
    editor.select([...now.before, ...[...views.value.values()].filter((view) => overlaps(view, box)).map(({ id }) => id)]);
  }
}

/** The size that a node gets when its edge has been dragged to the place. Only what belongs to the edge changes. */
function sizeAt({ start, edge, size }: Extract<Action, { do: "resize" }>, place: Place) {
  const { zoom } = camera.value;
  return { ...(edge !== "height" && { width: size.width + (place.x - start.x) / zoom }), ...(edge !== "width" && { height: size.height + (place.y - start.y) / zoom }) };
}

/** Two fingers move the view and zoom at the same time: what is between them stays between them. */
function pinch(before: [Place, Place], now: [Place, Place]) {
  const between = ([first, second]: [Place, Place]) => ({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 });
  const apart = ([first, second]: [Place, Place]) => Math.hypot(first.x - second.x, first.y - second.y);
  const [from, to] = [between(before), between(now)];
  const moved = { ...camera.value, x: camera.value.x + to.x - from.x, y: camera.value.y + to.y - from.y };
  camera.value = apart(before) > 0 ? zoomed(moved, (moved.zoom * apart(now)) / apart(before), to) : moved;
}

/** Finds the port that the user means: the one below the pointer, also when it does not match, or else the nearest one that does. */
function aim(place: Place, event: PointerEvent) {
  const pointer = toDrawing(camera.value, place);
  const below = document.elementFromPoint(event.clientX, event.clientY);
  const more = below?.closest<HTMLElement>(".more");
  // The port that is wanted can be one of those that are not shown.
  if (more) editor.open.add(more.closest<HTMLElement>("[data-node]")!.dataset.node!);
  const port = below?.closest<HTMLElement>("[data-port]");
  const reasons = editor.linkingReasons.value!;
  const pointed = port && { node: port.closest<HTMLElement>("[data-node]")!.dataset.node!, port: port.dataset.port! };
  const isOther = pointed && keyOf(pointed) !== keyOf(linking.value!.end);
  const reason = isOther ? reasons.get(keyOf(pointed)) : undefined;
  const target = isOther ? (reason === undefined ? pointed : undefined) : nearestMatch(pointer, reasons);
  linking.value = { ...linking.value!, pointer, target, reason };
}

function nearestMatch(pointer: Place, reasons: ReadonlyMap<string, string | undefined>): DrawnEnd | undefined {
  let best: { end: DrawnEnd; distance: number } | undefined;
  for (const view of views.value.values()) {
    for (const { address } of [...view.inputs, ...view.outputs]) {
      const end = { node: view.id, port: address };
      if (reasons.get(keyOf(end)) !== undefined) continue;
      const place = placeOfPort(view, address)!;
      const distance = Math.hypot(place.x - pointer.x, place.y - pointer.y) * camera.value.zoom;
      if (distance < (best?.distance ?? near)) best = { end, distance };
    }
  }
  return best?.end;
}

function finish(event: PointerEvent) {
  pointers.delete(event.pointerId);
  const now = action.value;
  action.value = undefined;
  // Without a movement, a resize was a click, and changes nothing.
  if (now?.do === "move" || now?.do === "resize") editor.drag();
  if (now?.do === "pan" && now.clears && !now.hasMoved) editor.select([]);
  // Without a movement, it was a click, and the other end is chosen with the next one.
  if (now?.do === "link" && now.hasMoved && linking.value) {
    // The device can take a finger away from the page, and then the user has not let go.
    if (linking.value.target && event.type !== "pointercancel") editor.link(linking.value.end, linking.value.target);
    linking.value = undefined;
  }
}

function wheel(event: WheelEvent) {
  // A wheel can count in pixels, lines or pages.
  const distance = event.deltaY * (event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 33 : 300);
  editor.zoomBy(Math.exp(-Math.max(-300, Math.min(300, distance)) * (event.ctrlKey ? 0.006 : 0.0015)), placeOf(event));
}

const steps: Record<string, [number, number]> = { ArrowLeft: [-grid, 0], ArrowRight: [grid, 0], ArrowUp: [0, -grid], ArrowDown: [0, grid] };
/**
 * The keys work wherever the user has just been in the editor, such as at a button that is gone after it was clicked. A field where something is written
 * keeps its keys, and so do the tree of flows and everything outside of the editor.
 */
function key(event: KeyboardEvent) {
  const at = event.target as HTMLElement;
  if (at !== document.body && (!at.closest('[data-plugin="flow"]') || at.closest("input, textarea, select, [data-own-keys]"))) return;
  const { key: pressed, shiftKey } = event;
  const isCommand = event.ctrlKey || event.metaKey;
  const step = steps[pressed];
  const commands: Record<string, () => void> = {
    z: shiftKey ? editor.redo : editor.undo,
    y: editor.redo,
    c: editor.copy,
    v: editor.paste,
    x: () => (editor.copy(), editor.removeSelected()),
    a: editor.selectAll,
  };
  const keys: Record<string, () => void> = {
    Delete: editor.removeSelected,
    Backspace: editor.removeSelected,
    Escape: () => (linking.value ? (linking.value = undefined) : editor.select([])),
    "+": () => editor.zoomBy(zoomStep),
    "-": () => editor.zoomBy(1 / zoomStep),
    "0": () => editor.zoomTo(1),
    f: editor.showAll,
  };
  const run = step && !isCommand ? () => (event.altKey ? editor.stretch : editor.nudge)(step[0], step[1]) : isCommand ? commands[pressed.toLowerCase()] : keys[pressed];
  if (!run) return;
  event.preventDefault();
  run();
}

/** A block or an object that is dragged here from the list. Only the list of this plugin uses this type of data. */
function drop(event: DragEvent) {
  const text = event.dataTransfer?.getData("application/x-f1-node");
  if (text) editor.add(JSON.parse(text) as NewNode, toDrawing(camera.value, placeOf(event)));
  canvas.value!.focus({ preventScroll: true });
}

const drawnLink = computed(() => {
  const now = linking.value;
  const view = now && views.value.get(now.end.node);
  if (!now || !view) return undefined;
  const from = placeOfPort(view, now.end.port)!;
  const target = now.target && placeOfPort(views.value.get(now.target.node)!, now.target.port);
  const to = target ?? now.pointer;
  return now.side === "output" ? curveBetween(from, to) : curveBetween(to, from);
});
/** The colour is that of the output, which can be the end that is still missing. */
const drawnType = computed(() => {
  const now = linking.value;
  if (!now || now.side === "output") return now?.portType;
  const view = now.target && views.value.get(now.target.node);
  return view?.outputs.find(({ address }) => address === now.target!.port)?.portType ?? now.portType;
});
const inWindow = ({ x, y }: Place) => ({ left: `${x * camera.value.zoom + camera.value.x}px`, top: `${y * camera.value.zoom + camera.value.y}px` });
const selecting = computed(() => (action.value?.do === "select" ? boxBetween(action.value.start, action.value.end) : undefined));
const dots = computed(() => {
  const { x, y, zoom } = camera.value;
  const size = grid * zoom * (zoom < 0.6 ? 4 : 1);
  return { backgroundPosition: `${x}px ${y}px`, backgroundSize: `${size}px ${size}px` };
});
const choosePort = (node: string, port: PortView) => beginLink({ node, port: port.address }, { x: 0, y: 0 });
</script>

<template>
  <div
    ref="canvas"
    class="canvas"
    :class="{ linking: linking !== undefined, panning: action?.do === 'pan' && action.hasMoved }"
    :style="dots"
    tabindex="0"
    role="application"
    aria-label="Drawing of the flow"
    @pointerdown="begin"
    @pointermove="move"
    @pointerup="finish"
    @pointercancel="finish"
    @wheel.prevent="wheel"
    @dragover.prevent
    @drop.prevent="drop"
  >
    <div class="drawing" :style="{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` }">
      <svg class="links" width="1" height="1">
        <FlowLink v-for="link in drawing.links" :key="link.id" :link="link" :editor="editor" />
      </svg>
      <FlowNode v-for="node in drawing.nodes" :key="node.id" :node="node" :view="views.get(node.id)!" :editor="editor" @choose-port="(port) => choosePort(node.id, port)" />
      <svg v-if="drawnLink" class="links above" width="1" height="1"><path :class="drawnType" :d="drawnLink" :style="{ stroke: `var(--f1-${drawnType})` }" /></svg>
    </div>
    <div v-if="selecting" class="selecting" :style="{ left: `${selecting.x}px`, top: `${selecting.y}px`, width: `${selecting.width}px`, height: `${selecting.height}px` }"></div>
    <p v-if="linking?.reason" class="reason" role="status" :style="inWindow(linking.pointer)">{{ linking.reason }}</p>
    <p v-if="editor.isLoaded.value && drawing.nodes.length === 0" class="empty">{{ editor.canEdit.value ? "Choose something under Blocks or Objects on the left, or drag it here" : "There is nothing in this flow yet" }}</p>
  </div>
</template>

<style scoped>
.canvas {
  background-color: var(--f1-surface);
  background-image: radial-gradient(circle, var(--f1-line) 1.2px, transparent 1.6px);
  height: 100%;
  /* Not "hidden", with which the browser would still scroll to a port that gets the focus, and put everything out of place. */
  overflow: clip;
  position: relative;
  /* The fingers move the drawing, and not the page. */
  touch-action: none;
}

.canvas:focus-visible {
  outline-offset: -3px;
}

.panning {
  cursor: grabbing;
}

.linking {
  cursor: crosshair;
}

.drawing {
  position: absolute;
  transform-origin: 0 0;
}

.links {
  left: 0;
  overflow: visible;
  position: absolute;
  top: 0;
}

.above {
  pointer-events: none;
  z-index: 1;
}

.above path {
  fill: none;
  stroke-width: 2.5;
}

.above .event {
  stroke-dasharray: 6 4;
}

.selecting {
  background: color-mix(in srgb, var(--f1-accent) 12%, transparent);
  border: 1px solid var(--f1-accent);
  box-sizing: border-box;
  pointer-events: none;
  position: absolute;
}

.reason {
  background: var(--f1-card);
  border: 1px solid var(--f1-bad);
  border-radius: var(--f1-radius);
  font-size: 0.8rem;
  margin: 1.2rem 0 0 1.2rem;
  max-width: 18rem;
  padding: 0.35rem 0.6rem;
  pointer-events: none;
  position: absolute;
  width: max-content;
  z-index: 2;
}

.empty {
  color: var(--f1-quiet);
  inset: 45% 1rem auto;
  margin: 0;
  pointer-events: none;
  position: absolute;
  text-align: center;
}
</style>

<script setup lang="ts">
/**
 * Where nodes and lines are drawn, for `DrawingArea` in the SDK. The background is dragged to move the view, and the wheel or two fingers zoom. Nodes are dragged to move
 * them, by their edges to change their size, and with Shift the background selects what it is dragged over. A line is drawn from a port to another one, by dragging or with
 * a click on each.
 */
import { computed, onMounted, onScopeDispose, ref, useTemplateRef } from "vue";
import { boxBetween, curveBetween, endKey, grid, overlaps, TemplateSlot, toDrawing, zoomed, zoomStep, type Box, type Camera, type DrawingActions, type DrawingEnd, type DrawingLine, type DrawingNode, type DrawingRegion, type DrawingView, type Place } from "@f1/sdk/vue";
import DrawnLine from "./DrawingLine.vue";
import ZoomButtons from "./ZoomButtons.vue";

const { view, lines, selected, regions = [], canEdit = false, actions } = defineProps<{ label: string; view: DrawingView; lines: readonly DrawingLine[]; regions?: readonly DrawingRegion[]; selected: ReadonlySet<string>; canEdit?: boolean; actions: DrawingActions; emptyText?: string }>();
const emit = defineEmits<{ "update:selected": [ids: ReadonlySet<string>] }>();
const { camera, linking, nodes, reasons } = view;
const canvas = useTemplateRef("canvas");

const byId = computed(() => new Map(nodes.value.map((node) => [node.id, node])));
const portAt = ({ node, port }: DrawingEnd) => byId.value.get(node)?.ports.find(({ id }) => id === port);
const select = (ids: Iterable<string>) => emit("update:selected", new Set(ids));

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
/** What scrolls with the wheel by itself, as long as there is more than it has room for. */
const ownWheel = "[data-own-wheel]";
/** In pixels. How near a port the pointer has to be, for the port to be meant. */
const near = 24;

const placeOf = (event: { clientX: number; clientY: number }): Place => {
  const { left, top } = canvas.value!.getBoundingClientRect();
  return { x: event.clientX - left, y: event.clientY - top };
};
const hasLeft = (start: Place, { x, y }: Place) => Math.hypot(x - start.x, y - start.y) > steady;
const closest = (event: PointerEvent, name: string): HTMLElement | undefined => (event.target as Element).closest<HTMLElement>(`[data-${name}]`) ?? undefined;

const resizing = new ResizeObserver(([entry]) => {
  const { width, height } = entry!.contentRect;
  view.setWindowSize({ width, height });
});
onMounted(() => {
  resizing.observe(canvas.value!);
  window.addEventListener("keydown", key);
});
onScopeDispose(() => {
  resizing.disconnect();
  window.removeEventListener("keydown", key);
});
function begin(event: PointerEvent) {
  if (event.button > 1) return;
  const place = placeOf(event);
  pointers.set(event.pointerId, place);
  if (pointers.size > 1) {
    actions.letGo();
    action.value = undefined;
    return;
  }
  // A text that was selected in a node is not what the keys are about any more.
  if (!(event.target as Element).closest(ownPointer)) getSelection()?.removeAllRanges();
  // So that the keys work on what was clicked.
  canvas.value!.focus({ preventScroll: true });
  const port = closest(event, "port");
  if (port && canEdit && event.button === 0) {
    if (!view.choosePort({ node: closest(event, "node")!.dataset.node!, port: port.dataset.port! })) return;
    action.value = { do: "link", start: place, hasMoved: false };
    return canvas.value!.setPointerCapture(event.pointerId);
  }
  // A click near a port that lights up means that port.
  view.finishLinking();
  const edge = closest(event, "resize");
  const pressed = event.target as Element;
  /** Something that a look shows, which can be a button of its own. Those of the frame, such as "10 more", only do what they say. */
  const isOnButton = pressed.closest("button") !== null;
  if (isOnButton && !pressed.closest("[data-look]")) return;
  if (edge && event.button === 0) {
    const id = closest(event, "node")!.dataset.node!;
    const { width, height } = byId.value.get(id)!;
    select([id]);
    action.value = { do: "resize", start: place, hasMoved: false, node: id, edge: edge.dataset.resize!, size: { width, height } };
    return;
  }
  const part = closest(event, "node")?.dataset.node ?? closest(event, "link")?.dataset.link;
  if (part !== undefined && event.button === 0) {
    const adds = event.shiftKey || event.ctrlKey || event.metaKey;
    if (adds) select(selected.has(part) ? [...selected].filter((id) => id !== part) : [...selected, part]);
    else if (!selected.has(part)) select([part]);
    if (pressed.closest(ownPointer)) return;
    // Someone who can only look moves the view instead, wherever the finger is.
    if (canEdit) action.value = { do: "move", start: place, hasMoved: false };
    else action.value = { do: "pan", start: place, camera: camera.value, hasMoved: false, clears: false, isOnButton };
  } else if (event.shiftKey && event.button === 0) action.value = { do: "select", start: place, end: place, before: selected };
  else action.value = { do: "pan", start: place, camera: camera.value, hasMoved: false, clears: true, isOnButton };
  // The click would otherwise be one on the drawing, and not on the button.
  if (!isOnButton) canvas.value!.setPointerCapture(event.pointerId);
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
    actions.move({ x: (place.x - now.start.x) / zoom, y: (place.y - now.start.y) / zoom });
  } else if (now?.do === "resize") {
    if (!now.hasMoved && !hasLeft(now.start, place)) return;
    // Not before, since a double click would then be one on the drawing.
    if (!now.hasMoved) canvas.value!.setPointerCapture(event.pointerId);
    now.hasMoved = true;
    actions.resize(now.node, sizeAt(now, place));
  } else if (now?.do === "select") {
    now.end = place;
    const box = boxBetween(toDrawing(camera.value, now.start), toDrawing(camera.value, place));
    select([...now.before, ...nodes.value.filter((node) => overlaps(node, box)).map(({ id }) => id)]);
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
  const more = below?.closest<HTMLElement>("[data-more]");
  // The port that is wanted can be one of those that are not shown.
  if (more) actions.showMore?.(more.closest<HTMLElement>("[data-node]")!.dataset.node!);
  const port = below?.closest<HTMLElement>("[data-port]");
  const pointed = port && { node: port.closest<HTMLElement>("[data-node]")!.dataset.node!, port: port.dataset.port! };
  const isOther = pointed && endKey(pointed) !== endKey(linking.value!.end);
  const reason = isOther ? reasons.value!.get(endKey(pointed)) : undefined;
  const target = isOther ? (reason === undefined ? pointed : undefined) : nearestMatch(pointer);
  const { end, side } = linking.value!;
  linking.value = { end, side, pointer, ...(target && { target }), ...(reason !== undefined && { reason }) };
}

function nearestMatch(pointer: Place): DrawingEnd | undefined {
  let best: { end: DrawingEnd; distance: number } | undefined;
  for (const { id, ports } of nodes.value) {
    for (const port of ports) {
      const end = { node: id, port: port.id };
      if (reasons.value!.get(endKey(end)) !== undefined) continue;
      const distance = Math.hypot(port.x - pointer.x, port.y - pointer.y) * camera.value.zoom;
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
  if (now?.do === "move" || now?.do === "resize") actions.letGo();
  if (now?.do === "pan" && now.clears && !now.hasMoved) select([]);
  // Without a movement, it was a click, and the other end is chosen with the next one.
  if (now?.do === "link" && now.hasMoved && linking.value) {
    // The device can take a finger away from the page, and then the user has not let go.
    if (event.type === "pointercancel") linking.value = undefined;
    else view.finishLinking();
  }
}

function wheel(event: WheelEvent) {
  const scrolling = (event.target as Element).closest(ownWheel);
  if (scrolling && !event.ctrlKey && scrolling.scrollHeight > scrolling.clientHeight) return;
  event.preventDefault();
  // A wheel can count in pixels, lines or pages.
  const distance = event.deltaY * (event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 33 : 300);
  view.zoomBy(Math.exp(-Math.max(-300, Math.min(300, distance)) * (event.ctrlKey ? 0.006 : 0.0015)), placeOf(event));
}

/** A panel of the plugin can be somewhere else on the page than its view. */
const pluginOf = (part: Element) => part.closest<HTMLElement>("[data-plugin]")?.dataset.plugin;
const steps: Record<string, [number, number]> = { ArrowLeft: [-grid, 0], ArrowRight: [grid, 0], ArrowUp: [0, -grid], ArrowDown: [0, grid] };
/**
 * The keys work wherever the user has just been in the editor, such as at a button that is gone after it was clicked. A field where something is written
 * keeps its keys, and so does what has `data-own-keys` and everything outside of the plugin.
 */
function key(event: KeyboardEvent) {
  const at = event.target as HTMLElement;
  if (at !== document.body && (pluginOf(at) !== pluginOf(canvas.value!) || at.closest("input, textarea, select, [data-own-keys]"))) return;
  const { key: pressed, shiftKey } = event;
  const isCommand = event.ctrlKey || event.metaKey;
  // The browser copies a text that is selected in a node.
  if (isCommand && pressed.toLowerCase() === "c" && getSelection()?.isCollapsed === false) return;
  const step = steps[pressed];
  const { copy, paste, undo, redo, removeSelected, moveBy, resizeBy } = actions;
  const commands: Record<string, (() => void) | undefined> = {
    z: shiftKey ? redo : undo,
    y: redo,
    c: copy,
    v: paste,
    x: copy && (() => (copy(), removeSelected())),
    a: () => select([...nodes.value, ...lines].map(({ id }) => id)),
  };
  const keys: Record<string, () => void> = {
    Delete: removeSelected,
    Backspace: removeSelected,
    Escape: () => (linking.value ? (linking.value = undefined) : select([])),
    "+": () => view.zoomBy(zoomStep),
    "-": () => view.zoomBy(1 / zoomStep),
    "0": () => view.zoomTo(1),
    f: view.showAll,
  };
  const run = step && !isCommand ? () => (event.altKey ? resizeBy : moveBy)?.(step[0], step[1]) : isCommand ? commands[pressed.toLowerCase()] : keys[pressed];
  if (!run) return;
  event.preventDefault();
  run();
}

function drop(event: DragEvent) {
  if (event.dataTransfer) actions.drop?.(event.dataTransfer, toDrawing(camera.value, placeOf(event)));
  canvas.value!.focus({ preventScroll: true });
}

/** The line that is being drawn. Its look is that of the output, which can be the end that is still missing. */
const drawnLine = computed(() => {
  const now = linking.value;
  const begun = now && portAt(now.end);
  if (!now || !begun) return undefined;
  const target = now.target && portAt(now.target);
  const { colour, style } = now.side === "output" ? begun : (target ?? begun);
  const to = target ?? now.pointer;
  return { curve: now.side === "output" ? curveBetween(begun, to) : curveBetween(to, begun), colour, style };
});
function curveOf({ from, to }: DrawingLine): string | undefined {
  const [first, second] = [portAt(from), portAt(to)];
  return first && second && curveBetween(first, second);
}
/** While a line is drawn, a node that it cannot go to steps back as a whole. */
const isAside = ({ id, ports }: DrawingNode) => reasons.value !== undefined && ports.every((port) => {
  const key = endKey({ node: id, port: port.id });
  return reasons.value!.get(key) !== undefined && endKey(linking.value!.end) !== key;
});
const inWindow = ({ x, y }: Place) => ({ left: `${x * camera.value.zoom + camera.value.x}px`, top: `${y * camera.value.zoom + camera.value.y}px` });
const selecting = computed(() => (action.value?.do === "select" ? boxBetween(action.value.start, action.value.end) : undefined));
const dots = computed(() => {
  const { x, y, zoom } = camera.value;
  const size = grid * zoom * (zoom < 0.6 ? 4 : 1);
  return { backgroundPosition: `${x}px ${y}px`, backgroundSize: `${size}px ${size}px` };
});
</script>

<template>
  <div class="area">
    <div
      ref="canvas"
      class="canvas"
      :class="{ linking: linking !== undefined, panning: action?.do === 'pan' && action.hasMoved }"
      :style="dots"
      tabindex="0"
      role="application"
      :aria-label="label"
      @pointerdown="begin"
      @pointermove="move"
      @pointerup="finish"
      @pointercancel="finish"
      @wheel="wheel"
      @dragover.prevent
      @drop.prevent="drop"
    >
      <div class="drawing" :style="{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` }">
        <section v-for="region in regions" :key="region.id" class="region" :data-region="region.id" :aria-label="region.title" :style="{ left: `${region.x}px`, top: `${region.y}px`, width: `${region.width}px`, height: `${region.height}px` }">{{ region.title }}</section>
        <svg class="lines" width="1" height="1">
          <DrawnLine v-for="line in lines" :key="line.id" :line="line" :curve="curveOf(line)" :is-selected="selected.has(line.id)" />
        </svg>
        <div
          v-for="node in nodes"
          :key="node.id"
          class="node"
          :class="{ selected: selected.has(node.id), wrong: node.isWrong, aside: isAside(node) }"
          :style="{ left: `${node.x}px`, top: `${node.y}px`, width: `${node.width}px`, height: `${node.height}px` }"
          :data-node="node.id"
          role="group"
          :aria-label="node.title"
        >
          <!-- Before what is inside, since the marks of ports are at the same edge and must be above them. -->
          <template v-if="canEdit && node.canResize">
            <span class="edge right" data-resize="width"></span>
            <span class="edge bottom" data-resize="height"></span>
          </template>
          <TemplateSlot :content="$slots.node" :data="{ id: node.id }">{{ node.title }}</TemplateSlot>
          <span v-if="canEdit && node.canResize" class="edge corner" data-resize="both" title="Drag to change the size. A double click gives the node its own size" @dblclick="actions.resetSize?.(node.id)"></span>
        </div>
        <svg v-if="drawnLine" class="lines above" width="1" height="1"><path :class="drawnLine.style" :d="drawnLine.curve" :style="{ stroke: drawnLine.colour }" /></svg>
      </div>
      <div v-if="selecting" class="selecting" :style="{ left: `${selecting.x}px`, top: `${selecting.y}px`, width: `${selecting.width}px`, height: `${selecting.height}px` }"></div>
      <p v-if="linking?.reason" class="reason" role="status" :style="inWindow(linking.pointer)">{{ linking.reason }}</p>
      <p v-if="emptyText && view.isShown.value && nodes.length === 0" class="empty">{{ emptyText }}</p>
    </div>
    <ZoomButtons :view="view"><TemplateSlot :content="$slots.corner" /></ZoomButtons>
  </div>
</template>

<style scoped>
.area {
  height: 100%;
  position: relative;
}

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

.lines {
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
  stroke: var(--f1-accent);
  fill: none;
  stroke-width: 2.5;
}

.above .dashed {
  stroke-dasharray: 6 4;
}

.region {
  background: color-mix(in srgb, var(--f1-card) 45%, transparent);
  border: 1px dashed var(--f1-border);
  border-radius: 0.5rem;
  box-sizing: border-box;
  color: var(--f1-quiet);
  overflow: hidden;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
  pointer-events: none;
  position: absolute;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node {
  background: var(--f1-card);
  border-radius: 0.5rem;
  /* Not a border, which would move what is inside away from where the links end. */
  box-shadow: 0 0 0 1px var(--f1-border), var(--f1-shadow-node);
  cursor: default;
  position: absolute;
  transition: opacity 0.12s;
  user-select: none;
}

.selected {
  box-shadow: 0 0 0 2px var(--f1-accent), var(--f1-shadow-node);
}

.wrong:not(.selected) {
  box-shadow: 0 0 0 1.5px var(--f1-bad), var(--f1-shadow-node);
}

.aside {
  opacity: 0.35;
}

.edge {
  position: absolute;
}

.right {
  bottom: 10px;
  cursor: ew-resize;
  right: -4px;
  top: 0;
  width: 8px;
}

.bottom {
  bottom: -4px;
  cursor: ns-resize;
  height: 8px;
  left: 0;
  right: 10px;
}

.node > .corner {
  bottom: -4px;
  cursor: nwse-resize;
  height: 16px;
  right: -4px;
  width: 16px;
}

/* Two lines in the corner, only when they are needed. */
.node > .corner::after {
  border: solid var(--f1-quiet);
  border-width: 0 2px 2px 0;
  bottom: 7px;
  content: "";
  height: 6px;
  opacity: 0;
  position: absolute;
  right: 7px;
  width: 6px;
}

.node:hover > .corner::after,
.selected > .corner::after {
  opacity: 1;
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

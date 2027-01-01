<script setup lang="ts">
/** A drawing of every audio instance in F1, with its links across all flows and where it runs. Nothing can be changed in it, and a click opens what is behind an instance. */
import { computed, ref, watch } from "vue";
import { DrawingArea, ProgressText, useCanOpenView, useDrawingView, useOpenView, type DrawingActions, type DrawingNode } from "@f1/sdk/vue";
import { seenIn, seenText } from "./address.ts";
import OverviewLinkRow from "./OverviewLinkRow.vue";
import type { OpenedPlace, OverviewNode } from "./overview.ts";
import { useOverview } from "./use-overview.ts";

const { path } = defineProps<{ path?: string | undefined }>();
const emit = defineEmits<{ /** Another part of the drawing is seen. */ see: [text: string] }>();
const { isLoaded, overview } = useOverview();
const openView = useOpenView();
const canOpenExplorer = useCanOpenView("explorer");

const nodes = computed(() => new Map(overview.value.nodes.map((node) => [node.id, node])));
// The boundaries belong to what is to be seen, so they are measured too.
const view = useDrawingView({
  nodes: () => overview.value.nodes.map((node): DrawingNode => ({ id: node.id, title: node.object ? `${node.title}, ${node.type}` : node.title, x: node.x, y: node.y, width: node.width, height: node.height, ports: node.ports, isWrong: node.problems.length > 0 })),
  isReady: () => isLoaded.value,
  whyNot: () => "Links are created in the flow editor",
  link: () => {},
});
const given = seenIn(path);
/** All of it is too small to read on a phone, so that begins with the first instances, and is moved with a finger. */
const isNarrow = matchMedia("(max-width: 700px)").matches;
if (given) view.see(given);
else if (isNarrow) view.see({ x: 250, y: 330, zoom: 0.65 });
let telling: ReturnType<typeof setTimeout> | undefined;
watch(view.seen, (seen) => {
  if (!view.isShown.value) return;
  clearTimeout(telling);
  // Not for each step of a movement, since browsers limit how often an address may change.
  telling = setTimeout(() => emit("see", seenText(seen)), 300);
});

const nothing = () => {};
const actions: DrawingActions = { move: nothing, resize: nothing, letGo: nothing, moveBy: nothing, removeSelected: nothing, undo: nothing, redo: nothing };
const selected = ref<ReadonlySet<string>>(new Set());
/** An instance that is used in several flows, while the user chooses one of them. */
const choosing = ref<OverviewNode>();

function open({ plugin, path: to }: OpenedPlace) {
  choosing.value = undefined;
  if (plugin !== "explorer" || canOpenExplorer.value) openView(plugin, to);
}
function click(node: OverviewNode) {
  if (node.opens.length === 1) open(node.opens[0]!);
  else choosing.value = node;
}
const tooltip = ({ object, opens }: OverviewNode) => [object, `Opens ${opens.map(({ title }) => title).join(" or ")}`].filter(Boolean).join("\n");
</script>

<template>
  <p v-if="!isLoaded"><ProgressText text="Loading" /></p>
  <div v-else class="overview">
    <DrawingArea label="Drawing of all audio instances" :view="view" :lines="overview.lines" :regions="overview.regions" :selected="selected" :actions="actions" @update:selected="(ids) => (selected = ids)">
      <template #node="{ id }">
        <template v-for="node in [nodes.get(id)]" :key="id">
          <button v-if="node" type="button" class="audio-node" :class="{ empty: !node.object }" data-look :title="tooltip(node)" @click="click(node)">
            <b>{{ node.title }}</b>
            <small v-if="node.object">{{ node.type }}</small>
            <span v-if="node.state" class="state" :class="{ active: node.state.isActive }">{{ node.state.text }}</span>
            <span v-for="note in node.notes" :key="note" class="note" :title="note">{{ note }}</span>
            <span v-for="problem in node.problems" :key="problem" class="problem" :title="problem">{{ problem }}</span>
          </button>
          <OverviewLinkRow v-for="row in node?.rows" :key="row.id" :row="row" :style="{ top: `${row.y - node!.y}px` }" @open="open(row.opens)" />
          <span v-for="port in node?.ports" :key="port.id" class="port" :class="port.side" :style="{ top: `${port.y - node!.y}px` }">{{ port.label }}</span>
        </template>
      </template>
      <template #corner>
        <p class="legend"><span class="thick" />Audio<span class="dashed" />Event<span class="dotted" />Outside of links</p>
      </template>
    </DrawingArea>
    <section v-if="choosing" class="card choices" :aria-label="`Open ${choosing.title}`">
      <h2>{{ choosing.title }}</h2>
      <p>It is used in several flows.</p>
      <button v-for="place in choosing.opens" :key="place.path" type="button" @click="open(place)">Open {{ place.title }}</button>
      <button type="button" class="quiet" @click="choosing = undefined">Cancel</button>
    </section>
  </div>
</template>

<style scoped>
.overview {
  height: 100%;
  min-height: 20rem;
  position: relative;
}

.audio-node {
  align-content: start;
  background: none;
  border: 0;
  border-radius: inherit;
  color: var(--f1-text);
  display: grid;
  font-size: 0.85rem;
  height: 100%;
  inset: 0;
  justify-items: start;
  line-height: 22px;
  min-height: 0;
  padding: 4px 14px;
  position: absolute;
  text-align: left;
  width: 100%;
}

.audio-node > * {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.audio-node.empty {
  color: var(--f1-quiet);
}

.audio-node.empty b {
  font-weight: 400;
  line-height: 20px;
  white-space: normal;
}

small,
.note {
  color: var(--f1-quiet);
}

small,
.port {
  font-size: 0.75rem;
}

.state.active {
  color: var(--f1-good);
}

.problem {
  color: var(--f1-bad);
}

.port {
  color: var(--f1-quiet);
  line-height: 16px;
  max-width: 50%;
  overflow: hidden;
  pointer-events: none;
  position: absolute;
  text-overflow: ellipsis;
  translate: 0 -50%;
  white-space: nowrap;
}

.input {
  left: 10px;
}

.output {
  right: 10px;
}

.legend {
  align-items: center;
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-radius);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--f1-text-small);
  gap: calc(var(--f1-step) * 2);
  margin: 0;
  min-height: var(--f1-control);
  padding: 0 calc(var(--f1-step) * 3);
}

.legend span {
  border-top: 2px dashed var(--f1-event);
  width: 1.5rem;
}

.legend .thick {
  border-top: 5px solid var(--f1-stream);
}

.legend .dotted {
  border-top: 3px dotted var(--f1-stream);
}

/* The drawing needs the space. */
@media (max-width: 700px) {
  .legend {
    display: none;
  }
}

.choices {
  box-shadow: var(--f1-shadow-dialog);
  display: grid;
  gap: calc(var(--f1-step) * 2);
  left: calc(var(--f1-step) * 4);
  max-width: min(20rem, calc(100% - var(--f1-step) * 8));
  padding: calc(var(--f1-step) * 4);
  position: absolute;
  top: calc(var(--f1-step) * 4);
}

.choices h2,
.choices p {
  margin: 0;
}
</style>

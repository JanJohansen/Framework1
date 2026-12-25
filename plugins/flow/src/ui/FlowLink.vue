<script setup lang="ts">
/**
 * One link in the drawing: a solid line for a state, a dashed one for an event and a thick one for a stream, in the colour of the output. It lights up
 * for a moment each time it carries something, and is red when it cannot, with the reason.
 */
import { computed, onScopeDispose, ref, watch } from "vue";
import type { DrawnLink } from "../types/drawing.ts";
import { curveBetween } from "./geometry.ts";
import { placeOfPort } from "./node-view.ts";
import type { Editor } from "./use-editor.ts";

const { link, editor } = defineProps<{ link: DrawnLink; editor: Editor }>();

const portType = computed(() => editor.portTypeOf(link));
const state = computed(() => editor.linkState(link));
const curve = computed(() => {
  const [source, target] = [editor.views.value.get(link.from.node), editor.views.value.get(link.to.node)];
  const from = source && placeOfPort(source, link.from.port);
  const to = target && placeOfPort(target, link.to.port);
  return from && to && curveBetween(from, to);
});

/** In milliseconds. */
const lit = 700;
const isLit = ref(false);
let ending: ReturnType<typeof setTimeout> | undefined;
watch(
  () => state.value.carried?.ts,
  (now, before) => {
    // What it carried before the flow was opened is not something that happens now.
    if (now === undefined || before === undefined) return;
    isLit.value = true;
    clearTimeout(ending);
    ending = setTimeout(() => (isLit.value = false), lit);
  },
);
onScopeDispose(() => clearTimeout(ending));
</script>

<template>
  <g v-if="curve" class="link" :class="[portType, { selected: editor.selection.value.has(link.id), lit: isLit, wrong: state.problem !== undefined }]" :data-link="link.id" :style="{ '--colour': `var(--f1-${portType})` }">
    <title v-if="state.problem">{{ state.problem }}</title>
    <path class="glow" :d="curve" />
    <path class="line" :d="curve" />
    <!-- Wide enough to be hit. -->
    <path class="reach" :d="curve" />
  </g>
</template>

<style scoped>
path {
  fill: none;
}

.line {
  stroke: var(--colour);
  stroke-width: 2;
}

.event .line {
  stroke-dasharray: 6 4;
}

.stream .line {
  stroke-width: 5;
}

.wrong .line {
  stroke: var(--f1-bad);
}

.selected .line {
  stroke-width: 4;
}

.glow {
  opacity: 0;
  stroke: var(--colour);
  stroke-width: 10;
  transition: opacity 0.6s;
}

.lit .glow,
.selected .glow {
  opacity: 0.35;
  transition: none;
}

.link:hover .line {
  stroke-width: 3.5;
}

.reach {
  cursor: pointer;
  pointer-events: stroke;
  stroke: transparent;
  stroke-width: 16;
}
</style>

<script setup lang="ts">
/**
 * One line in a drawing. It lights up for a moment each time it carries something, and is red when something is wrong with it, with the reason.
 */
import { onScopeDispose, ref, watch } from "vue";
import type { DrawingLine } from "@f1/sdk/vue";

const { line } = defineProps<{ line: DrawingLine; /** Missing when one of its ends is not there. */ curve: string | undefined; isSelected: boolean }>();

/** In milliseconds. */
const lit = 700;
const isLit = ref(false);
let ending: ReturnType<typeof setTimeout> | undefined;
watch(
  () => line.carriedAt,
  (now, before) => {
    // What it carried before the drawing was opened is not something that happens now.
    if (now === undefined || before === undefined) return;
    isLit.value = true;
    clearTimeout(ending);
    ending = setTimeout(() => (isLit.value = false), lit);
  },
);
onScopeDispose(() => clearTimeout(ending));
</script>

<template>
  <g v-if="curve" class="link" :class="[line.style, { selected: isSelected, lit: isLit || line.isActive, wrong: line.problem !== undefined }]" :data-link="line.id" :style="{ '--colour': line.colour ?? 'var(--f1-quiet)' }">
    <title v-if="line.problem">{{ line.problem }}</title>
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

.dashed .line {
  stroke-dasharray: 6 4;
}

.dotted .line {
  stroke-dasharray: 1 6;
  stroke-linecap: round;
  stroke-width: 3;
}

.thick .line {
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

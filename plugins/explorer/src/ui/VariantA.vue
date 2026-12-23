<script setup lang="ts">
// PROTOTYPE A: a star. F1 is in the middle, and every program keeps its place around it, also when only a path is shown.
import { computed, ref } from "vue";
import FlowLine from "./FlowLine.vue";
import { isSent, programs, subscribed, total, type MadeUpObject, type Part, type Program } from "./made-up.ts";
import PartMark from "./PartMark.vue";
import ProgramCard from "./ProgramCard.vue";
import { useSize } from "./use-size.ts";

const { object, selected } = defineProps<{ object?: MadeUpObject; selected?: string }>();
const emit = defineEmits<{ select: [name: string] }>();
const area = ref<HTMLElement | null>(null);
const size = useSize(area);
const card = { width: 148, height: 54 };

const canvas = computed(() => {
  const least = (programs.value.length * 165) / (2 * Math.PI);
  let x = Math.max(size.width / 2 - card.width / 2 - 12, 160);
  let y = Math.max(size.height / 2 - card.height / 2 - 12, 170);
  const average = Math.sqrt((x * x + y * y) / 2);
  if (average < least) [x, y] = [x * (least / average), y * (least / average)];
  return { x, y, width: 2 * x + card.width + 24, height: 2 * y + card.height + 24 };
});
const kinds = ["plugin", "browser", "device"];
const placed = computed(() => {
  const sorted = programs.value.toSorted((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
  const { x: radiusX, y: radiusY, width, height } = canvas.value;
  const middle = { x: width / 2, y: height / 2 };
  return sorted.map((program, index) => {
    const angle = Math.PI * 0.8 + (index / sorted.length) * 2 * Math.PI;
    const x = middle.x + radiusX * Math.cos(angle);
    const y = middle.y + radiusY * Math.sin(angle);
    const length = Math.hypot(x - middle.x, y - middle.y);
    const side = { x: (-(y - middle.y) / length) * 5, y: ((x - middle.x) / length) * 5 };
    const line = (from: { x: number; y: number }, to: { x: number; y: number }, by: number) => `M${from.x + side.x * by} ${from.y + side.y * by}L${to.x + side.x * by} ${to.y + side.y * by}`;
    return { program, x, y, up: line({ x, y }, middle, 1), down: line(middle, { x, y }, -1), label: { x: middle.x + (x - middle.x) * 0.52, y: middle.y + (y - middle.y) * 0.52 } };
  });
});
const partsFor = ({ name }: Program): Part[] => (object ? object.parts.filter((part) => (name === object.owner ? isSent(object, part) : subscribed[object.id]![name]?.includes(part.name))) : []);
const isInPath = (program: Program) => !object || program.name === object.owner || partsFor(program).length > 0;
</script>

<template>
  <div ref="area" class="area">
    <div class="canvas" :style="{ width: `${canvas.width}px`, height: `${canvas.height}px` }">
      <svg :width="canvas.width" :height="canvas.height" aria-hidden="true">
        <template v-for="{ program, up, down } in placed" :key="program.name">
          <template v-if="!object">
            <FlowLine :d="up" :rate="program.up" :is-broken="!!program.problem && !program.isAway" />
            <FlowLine v-if="!program.problem" :d="down" :rate="program.down" colour="var(--f1-good)" />
          </template>
          <FlowLine v-else-if="program.name === object.owner" :d="up" :rate="partsFor(program).length * 3" />
          <FlowLine v-else-if="isInPath(program)" :d="down" :rate="partsFor(program).length * 3" colour="var(--f1-good)" />
        </template>
      </svg>
      <div class="hub" :style="{ left: `${canvas.width / 2}px`, top: `${canvas.height / 2}px` }"><strong>F1</strong><small>{{ total }} msg/s</small></div>
      <template v-for="{ program, x, y, label } in placed" :key="program.name">
        <ProgramCard v-if="isInPath(program)" class="placed" :program="program" :is-selected="selected === program.name" :style="{ left: `${x}px`, top: `${y}px`, width: `${card.width}px`, height: `${card.height}px` }" @click="emit('select', program.name)" />
        <i v-else class="placed ghost" :style="{ left: `${x}px`, top: `${y}px` }" />
        <span v-if="object && isInPath(program)" class="placed label" :style="{ left: `${label.x}px`, top: `${label.y}px` }">
          <span v-for="part in partsFor(program)" :key="part.name"><PartMark :kind="part.kind" is-filled /> {{ part.name }}</span>
          <span v-if="partsFor(program).length === 0">nothing is sent</span>
        </span>
      </template>
    </div>
  </div>
</template>

<style scoped>
.area { height: 100%; overflow: auto; }
.canvas { margin: auto; position: relative; }
svg { display: block; }
.hub { align-items: center; background: var(--f1-raised); border: 2px solid var(--f1-accent); border-radius: 50%; display: flex; flex-direction: column; height: 92px; justify-content: center; position: absolute; transform: translate(-50%, -50%); width: 92px; }
.hub strong { font-size: 1.3rem; }
.hub small { color: var(--f1-quiet); }
.placed { position: absolute; transform: translate(-50%, -50%); }
.ghost { background: var(--f1-border); border-radius: 50%; height: 7px; width: 7px; }
.label { background: var(--f1-surface); border: 1px solid var(--f1-border); border-radius: 0.4rem; font-size: 0.75rem; padding: 0.15rem 0.4rem; white-space: nowrap; }
.label > span { align-items: center; display: flex; gap: 0.3rem; }
</style>

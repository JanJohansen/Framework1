<script setup lang="ts">
// PROTOTYPE B: from left to right, as in the flow editor. Those who own objects are on the left, and those who subscribe on the right.
// A program that does both is on both sides. For an object, F1 opens up and shows each output with lines of its own.
import { computed, ref } from "vue";
import FlowLine from "./FlowLine.vue";
import { isSent, programs, subscribed, total, type MadeUpObject, type Program } from "./made-up.ts";
import PartMark from "./PartMark.vue";
import ProgramCard from "./ProgramCard.vue";
import { useSize } from "./use-size.ts";

const { object, selected } = defineProps<{ object?: MadeUpObject; selected?: string }>();
const emit = defineEmits<{ select: [name: string] }>();
const area = ref<HTMLElement | null>(null);
const size = useSize(area);
const row = 66, cardHeight = 52, top = 34;

const left = computed(() => programs.value.filter(({ name, owns, kind, problem, isAway }) => (object ? name === object.owner : owns > 0 || (kind === "plugin" && problem && !isAway))));
const right = computed(() => programs.value.filter(({ name, subscriptions, isAway }) => (object ? subscribed[object.id]![name] : subscriptions > 0 || isAway)));
const isNarrow = computed(() => size.width < 600);
const card = computed(() => (isNarrow.value ? 118 : 180));
const bar = computed(() => (isNarrow.value ? (object ? 96 : 56) : object ? 200 : 110));
const height = computed(() => Math.max(size.height - 4, top + 10 + row * Math.max(left.value.length, right.value.length, object?.parts.length ?? 0)));
const width = computed(() => Math.max(size.width, card.value * 2 + bar.value + 40));
const rightX = computed(() => width.value - card.value - 12);
const barX = computed(() => (width.value - bar.value) / 2);
const yOf = (index: number, count: number) => top + (height.value - top) / 2 + (index - (count - 1) / 2) * row;
const curve = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
/** The lines reach F1 closer together than the programs are, so that they do not cross. */
const lines = computed(() => {
  if (!object) {
    return [
      ...left.value.map((one, index) => ({ key: `l${one.name}`, d: curve(12 + card.value, yOf(index, left.value.length), barX.value, yOf(index, left.value.length)), rate: one.up, colour: "var(--f1-accent)", isBroken: !!one.problem })),
      ...right.value.map((one, index) => ({ key: `r${one.name}`, d: curve(barX.value + bar.value, yOf(index, right.value.length), rightX.value, yOf(index, right.value.length)), rate: one.down, colour: "var(--f1-good)", isBroken: false })),
    ];
  }
  return object.parts.flatMap((part, index) => {
    const y = yOf(index, object.parts.length);
    const colour = part.kind === "event" ? "var(--f1-warning)" : "var(--f1-accent)";
    const receivers = right.value.map((one, place) => ({ one, place })).filter(({ one }) => subscribed[object.id]![one.name]!.includes(part.name));
    return [
      { key: `l${part.name}`, d: curve(12 + card.value, yOf(0, 1), barX.value, y), rate: isSent(object, part) ? 4 : 0, colour, isBroken: false },
      ...receivers.map(({ one, place }) => ({ key: `r${part.name}${one.name}`, d: curve(barX.value + bar.value, y, rightX.value, yOf(place, right.value.length)), rate: 4, colour, isBroken: false })),
    ];
  });
});
const onBothSides = ({ name }: Program) => left.value.some((one) => one.name === name) && right.value.some((one) => one.name === name);
</script>

<template>
  <div ref="area" class="area">
    <div class="canvas" :style="{ width: `${width}px`, height: `${height}px` }">
      <svg :width="width" :height="height" aria-hidden="true"><FlowLine v-for="line in lines" :key="line.key" v-bind="{ d: line.d, rate: line.rate, colour: line.colour, isBroken: line.isBroken }" /></svg>
      <h2 :style="{ left: '12px' }">{{ object ? "Owner" : "Own objects" }}</h2>
      <h2 :style="{ left: `${rightX}px` }">{{ object ? "Who gets it" : "Subscribe" }}</h2>
      <div class="hub" :style="{ left: `${barX}px`, width: `${bar}px`, top: `${top}px` }"><strong>F1</strong><small v-if="!object">{{ total }} msg/s</small></div>
      <template v-if="object">
        <span v-for="(part, index) in object.parts" :key="part.name" class="part" :style="{ left: `${barX + 8}px`, width: `${bar - 16}px`, top: `${yOf(index, object.parts.length)}px` }">
          <PartMark :kind="part.kind" :is-filled="isSent(object, part)" /><span>{{ part.name }}<small v-if="!isNarrow">{{ part.kind === "state" ? "always sent" : isSent(object, part) ? "sent on request" : "not sent now" }}</small></span>
        </span>
      </template>
      <ProgramCard v-for="(one, index) in left" :key="`l${one.name}`" class="placed" :program="one" :is-selected="selected === one.name" :style="{ left: '12px', top: `${yOf(index, left.length)}px`, width: `${card}px`, height: `${cardHeight}px` }" @click="emit('select', one.name)" />
      <ProgramCard v-for="(one, index) in right" :key="`r${one.name}`" class="placed" :class="{ both: onBothSides(one) }" :program="one" :is-selected="selected === one.name" :style="{ left: `${rightX}px`, top: `${yOf(index, right.length)}px`, width: `${card}px`, height: `${cardHeight}px` }" @click="emit('select', one.name)" />
      <p v-if="object && right.length === 0" :style="{ left: `${rightX}px`, top: `${yOf(0, 1)}px`, width: `${card}px` }">Nobody subscribes to it now.</p>
    </div>
  </div>
</template>

<style scoped>
.area { height: 100%; overflow: auto; }
.canvas { position: relative; }
svg { display: block; }
h2 { margin: 0; position: absolute; top: 8px; }
.hub { align-items: center; background: color-mix(in srgb, var(--f1-raised), transparent 35%); border: 2px solid var(--f1-accent); border-radius: 0.8rem; bottom: 8px; box-sizing: border-box; display: flex; flex-direction: column; padding-top: 0.5rem; position: absolute; }
.hub strong { font-size: 1.3rem; }
.hub small, .part small { color: var(--f1-quiet); }
.placed, .part, p { position: absolute; transform: translateY(-50%); }
.part { align-items: center; background: var(--f1-surface); border-radius: 0.4rem; box-sizing: border-box; display: flex; gap: 0.5rem; line-height: 1.25; padding: 0.35rem 0.5rem; }
.part small { display: block; }
p { color: var(--f1-quiet); margin: 0; }
</style>

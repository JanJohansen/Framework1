<script setup lang="ts">
/**
 * The last day of an output as a small graph, which opens its history. What cannot be drawn so small, such as texts and events, and what is not recorded
 * has a small clock instead, which is seen when the mouse is over the row. It is fetched when it comes into view, and again at most once a minute while the value changes.
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from "vue";
import { addressOfOutput, type History } from "@f1/sdk";
import { Icon, useF1 } from "@f1/sdk/vue";
import { coloursOf, linesOf, numbersOf, pictureOf, rangeLengths, stepsOf, timesOf, valuesOf, type Period } from "./history.ts";
import type { PortLine } from "./object-details.ts";
import { useShownObject } from "./use-shown-object.ts";

const { port } = defineProps<{ port: PortLine }>();
const f1 = useF1();
const shown = useShownObject();

const [width, height] = [110, 22];
/** In milliseconds. */
const pause = 60_000;
const answer = shallowRef<Period & { history: History }>();
let isInView = false;
let next = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let isGone = false;

function load() {
  if (!isInView || port.isEvent || timer !== undefined) return;
  timer = setTimeout(
    async () => {
      next = Date.now() + pause;
      const history = (await f1.get(addressOfOutput(shown.id, port.name) as `${string}:outputs.${string}`, { history: { seconds: rangeLengths.day / 1000, maxEntries: 60 } }).catch(() => undefined)) as History | undefined;
      timer = undefined;
      if (history && !isGone) answer.value = { history, from: history.to - rangeLengths.day, to: history.to };
    },
    Math.max(0, next - Date.now()),
  );
}

const button = useTemplateRef("button");
// It is not in view where there is no room for the column either.
const observer = new IntersectionObserver((entries) => {
  isInView = entries.at(-1)!.isIntersecting;
  if (isInView && !answer.value) load();
});
onMounted(() => observer.observe(button.value!));
onBeforeUnmount(() => {
  isGone = true;
  clearTimeout(timer);
  observer.disconnect();
});
watch(() => port.time, load);

const x = (time: number) => ((time - answer.value!.from) / (answer.value!.to - answer.value!.from)) * width;
const picture = computed(() => pictureOf(port, answer.value));
/** The lines of a number. */
const paths = computed(() => {
  if (!picture.value.hasContent || picture.value.look !== "graph") return [];
  const numbers = picture.value.spans.flatMap((span) => numbersOf(span)?.average ?? []);
  const [least, most] = [Math.min(...numbers), Math.max(...numbers)];
  const y = (value: number) => (most === least ? height / 2 : height - 2 - ((value - least) / (most - least)) * (height - 4));
  return linesOf(picture.value.spans).map((line) => stepsOf(line, ({ average }) => average, x, y));
});
/** The parts of a band, each with the colour of what it was for the longest time. */
const parts = computed(() => {
  if (!picture.value.hasContent || picture.value.look !== "band") return [];
  const { spans } = picture.value;
  const colours = coloursOf([...(port.choices?.keys() ?? [])], timesOf(spans).map(({ value }) => value));
  return spans.map((span) => {
    const [longest] = [...valuesOf(span)].sort((first, second) => second.duration - first.duration);
    return { x: x(span.from), width: Math.max(0.5, x(span.to) - x(span.from)), colour: colours.get(longest?.value) };
  });
});
const isDrawn = ref(false);
watch([paths, parts], () => (isDrawn.value = paths.value.length + parts.value.length > 0), { immediate: true });
</script>

<template>
  <button ref="button" type="button" class="quiet day" :aria-label="`History of ${port.label}`" title="The last day. Click for more" @click="shown.showHistory(port.name)">
    <svg v-if="isDrawn" class="graph" :viewBox="`0 0 ${width} ${height}`" :width="width" :height="height" aria-hidden="true">
      <path v-for="path in paths" :key="path" :d="path" />
      <rect v-for="part in parts" :key="part.x" :x="part.x" :width="part.width" y="4" :height="height - 8" :fill="part.colour" shape-rendering="crispEdges" />
    </svg>
    <span v-else class="clock"><Icon name="history" /></span>
  </button>
</template>

<style scoped>
.day {
  align-items: center;
  display: flex;
  justify-content: flex-start;
  margin-left: calc(var(--f1-step) * -1.5);
  min-width: var(--f1-control);
  padding: 0 calc(var(--f1-step) * 1.5);
}

.graph path {
  fill: none;
  stroke: var(--f1-state);
  stroke-width: 1.5;
}

.clock {
  color: var(--f1-quiet);
}

/* The same clock on every row would draw the eye more than the values. Where there is no mouse, it is always seen. */
@media (hover: hover) {
  .clock {
    opacity: 0;
  }

  :is([role="row"]:is(:hover, :focus-within), .day:is(:hover, :focus-visible)) .clock {
    opacity: 1;
  }
}
</style>

<script setup lang="ts">
/** The browser: which time is seen, the outputs with what they were, the drawing, and the log. The period and the outputs come from the web address. */
import { Icon, ProgressText } from "@f1/sdk/vue";
import { computed, ref, watch } from "vue";
import { addressOfOutput, momentText, periodText } from "@f1/sdk";
import { type BrowsePlace, type OutputPlace } from "./address.ts";
import { drawnOutput, lanesOf, summaryOf, textAt } from "./drawing.ts";
import HistoryDrawing from "./HistoryDrawing.vue";
import LogCard from "./LogCard.vue";
import type { HistoryObject } from "./overview.ts";
import { marked, moved, namedLengths, rangeOf, zoomed, type ShownPeriod } from "./period.ts";
import type { Descriptions } from "./use-descriptions.ts";
import { useHistories } from "./use-histories.ts";

const { place, objects, descriptions } = defineProps<{ place: BrowsePlace; objects: readonly HistoryObject[]; descriptions: Descriptions; /** The list of what one can choose is seen. */ isBuilding: boolean }>();
const emit = defineEmits<{ change: [place: BrowsePlace]; remove: [output: OutputPlace]; build: [] }>();

const addressOf = ({ object, output }: OutputPlace) => addressOfOutput(object, output);
const { histories, failures, now } = useHistories(() => place.shown.map(addressOf), () => place.period);
watch(() => place.shown, (shown) => shown.forEach(({ object }) => descriptions.ask(object)), { immediate: true });

const range = computed(() => rangeOf(place.period, now.value));
const nameOf = computed(() => new Map(objects.map(({ id, name }) => [id, name])));
const outputs = computed(() =>
  place.shown.map((output, index) => {
    const address = addressOf(output);
    const { history, known } = histories.get(address) ?? { history: undefined, known: { from: Infinity, to: -Infinity } };
    return drawnOutput({ address, objectName: nameOf.value.get(output.object) ?? output.object, facts: descriptions.factsOf(output.object, output.output), place: index, history, known }, range.value.from, range.value.to);
  }),
);
const lanes = computed(() => lanesOf(outputs.value, range.value.from, range.value.to));
const isLoading = computed(() => place.shown.some((output) => !histories.has(addressOf(output)) && !failures.has(addressOf(output))));

/** The moment that is pointed at, and how close to it something must be, which is a few pixels. */
const pointed = ref<number>();
const near = computed(() => place.period.length / 150);
const readingOf = (index: number) => {
  const output = outputs.value[index]!;
  if (failures.has(output.address)) return failures.get(output.address)!;
  if (!histories.has(output.address)) return "…";
  return pointed.value === undefined ? summaryOf(output) : textAt(output, pointed.value, near.value);
};

const isCut = computed(() => place.shown.some((output) => histories.get(addressOf(output))?.history.isCut));

const setPeriod = (period: ShownPeriod) => emit("change", { ...place, period });
function setLogsNumbers(isOn: boolean) {
  const { logsNumbers: _before, ...others } = place;
  emit("change", isOn ? { ...others, logsNumbers: true } : others);
}
/** The middle, or now when the end is followed, since one otherwise zooms away from what happens. */
const center = () => (place.period.to === undefined ? range.value.to : (range.value.from + range.value.to) / 2);
/** Another length keeps the end. */
const setLength = (length: number) => setPeriod({ ...place.period, length });
const names = Object.entries(namedLengths).map(([name, length]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), length }));
</script>

<template>
  <div class="browse">
    <!-- Without a drawing there is no time to choose. -->
    <div v-if="place.shown.length > 0" class="controls">
      <div role="group" aria-label="Range">
        <button v-for="{ name, length } in names" :key="name" type="button" :aria-pressed="place.period.length === length" @click="setLength(length)">{{ name }}</button>
      </div>
      <div role="group" aria-label="Navigate in time">
        <button type="button" aria-label="Back" title="Back" @click="setPeriod(moved(place.period, -1, now))"><Icon name="back" /></button>
        <button type="button" aria-label="Forward" title="Forward" :disabled="place.period.to === undefined" @click="setPeriod(moved(place.period, 1, now))"><Icon name="forward" /></button>
        <button type="button" :aria-pressed="place.period.to === undefined" @click="setPeriod({ length: place.period.length })">Now</button>
      </div>
      <div role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom out" title="Zoom out" @click="setPeriod(zoomed(place.period, 2, center(), now))"><Icon name="subtract" /></button>
        <button type="button" aria-label="Zoom in" title="Zoom in. One can also drag over a part of the drawing" @click="setPeriod(zoomed(place.period, 0.5, center(), now))"><Icon name="add" /></button>
      </div>
      <slot name="actions" />
      <p class="period">{{ pointed === undefined ? periodText(range.from, range.to) : momentText(pointed) }}</p>
    </div>

    <div v-if="place.shown.length === 0" class="empty">
      <p v-if="isBuilding">Choose what to look at in the list of what has been recorded. Up to eight can be seen together.</p>
      <template v-else>
        <p>Open one of the views, or build one from what has been recorded.</p>
        <button type="button" class="primary" @click="emit('build')">Build a view</button>
      </template>
    </div>
    <template v-else>
      <ul class="outputs" aria-label="What is shown">
        <li v-for="(output, index) in outputs" :key="output.address">
          <span class="swatch" :style="{ background: output.color }" aria-hidden="true" />
          <span class="what">{{ output.label }}<small>{{ output.objectName }}</small></span>
          <span class="reading">{{ readingOf(index) }}</span>
          <button type="button" class="quiet remove" :aria-label="`Remove ${output.label} of ${output.objectName}`" title="Remove" @click="emit('remove', place.shown[index]!)">×</button>
        </li>
      </ul>
      <div class="card drawn" :aria-busy="isLoading">
        <ProgressText v-if="isLoading" class="loading" text="Loading" />
        <HistoryDrawing
          v-model:pointed="pointed"
          :lanes="lanes"
          :from="range.from"
          :to="range.to"
          @mark="(from, to) => setPeriod(marked(from, to, now))"
          @zoom="(factor, around) => setPeriod(zoomed(place.period, factor, around, now))"
        />
      </div>
      <LogCard v-model:pointed="pointed" :logs-numbers="place.logsNumbers === true" @update:logs-numbers="setLogsNumbers" :outputs="outputs" :from="range.from" :to="range.to" :is-cut="isCut" />
    </template>
  </div>
</template>

<style scoped>
.browse {
  display: grid;
  gap: calc(var(--f1-step) * 3.5);
  grid-template-columns: minmax(0, 1fr);
}

p {
  margin: 0;
}

.controls {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 5);
}

.controls [role="group"] {
  display: flex;
  gap: var(--f1-step);
}

.controls button {
  align-items: center;
  background: none;
  border-color: var(--f1-line);
  display: flex;
  justify-content: center;
  min-width: var(--f1-control);
}

.controls button:hover:enabled:not([aria-pressed="true"]) {
  background: var(--f1-raised);
}

.controls [aria-pressed="true"] {
  background: var(--f1-selected);
  border-color: transparent;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 1.8;
}

.period {
  color: var(--f1-quiet);
  font-variant-numeric: tabular-nums;
}

.empty {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  justify-items: start;
  padding: calc(var(--f1-step) * 8) 0;
}

/* Below each other and as wide as they can be, so that what is read does not move when the numbers change. */
.outputs {
  display: grid;
  gap: 0 calc(var(--f1-step) * 6);
  grid-template-columns: repeat(auto-fill, minmax(min(24rem, 100%), 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.outputs li {
  align-items: center;
  border-bottom: 1px solid var(--f1-line);
  display: grid;
  gap: calc(var(--f1-step) * 2.5);
  grid-template-columns: auto minmax(0, 1fr) minmax(0, auto) auto;
  min-height: 2.8rem;
}

.what {
  display: grid;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

.reading {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  overflow-wrap: anywhere;
  text-align: right;
}

.swatch {
  border-radius: calc(var(--f1-radius) / 2);
  display: inline-block;
  height: 0.8rem;
  width: 0.8rem;
}

.remove {
  min-width: var(--f1-control);
  padding: 0;
}

.drawn {
  padding: calc(var(--f1-step) * 3);
}

@media (max-width: 700px) {
  .controls [role="group"]:first-child {
    flex-basis: 100%;
  }

  .controls [role="group"]:first-child button {
    flex: 1;
    padding-inline: var(--f1-step);
  }
}
</style>

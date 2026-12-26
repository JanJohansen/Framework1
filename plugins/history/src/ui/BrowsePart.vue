<script setup lang="ts">
/** The browser: which time is seen, the outputs with what they were, the drawing, and a list of what happened. The period and the outputs come from the web address. */
import { computed, ref, watch } from "vue";
import { addressOfOutput } from "@f1/sdk";
import { type BrowsePlace, type OutputPlace } from "./address.ts";
import { drawnOutput, happenedIn, lanesOf, summaryOf, textAt } from "./drawing.ts";
import HistoryDrawing from "./HistoryDrawing.vue";
import type { HistoryObject } from "./overview.ts";
import { marked, moved, namedLengths, rangeOf, zoomed, type ShownPeriod } from "./period.ts";
import { exactText, periodText } from "./time-texts.ts";
import type { Descriptions } from "./use-descriptions.ts";
import { useHistories } from "./use-histories.ts";

const { place, objects, descriptions } = defineProps<{ place: BrowsePlace; objects: readonly HistoryObject[]; descriptions: Descriptions; isListOpen: boolean }>();
const emit = defineEmits<{ change: [place: BrowsePlace]; remove: [output: OutputPlace]; choose: [] }>();

/** The list of what happened can be as long as there are events. */
const listedAtOnce = 100;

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

const happened = computed(() => happenedIn(outputs.value, range.value.from));
const showsAll = ref(false);
watch(() => place, () => (showsAll.value = false));
const listed = computed(() => (showsAll.value ? happened.value : happened.value.slice(0, listedAtOnce)));
const isCut = computed(() => place.shown.some((output) => histories.get(addressOf(output))?.history.isCut));

const setPeriod = (period: ShownPeriod) => emit("change", { ...place, period });
/** The middle, or now when the end is followed, since one otherwise zooms away from what happens. */
const center = () => (place.period.to === undefined ? range.value.to : (range.value.from + range.value.to) / 2);
/** Another length keeps the end. */
const setLength = (length: number) => setPeriod({ ...place.period, length });
const names = Object.entries(namedLengths).map(([name, length]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), length }));
</script>

<template>
  <div class="browse">
    <div class="controls">
      <div role="group" aria-label="How much">
        <button v-for="{ name, length } in names" :key="name" type="button" :aria-pressed="place.period.length === length" @click="setLength(length)">{{ name }}</button>
      </div>
      <div role="group" aria-label="When">
        <button type="button" aria-label="Back" title="Back" @click="setPeriod(moved(place.period, -1, now))"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg></button>
        <button type="button" aria-label="Forward" title="Forward" :disabled="place.period.to === undefined" @click="setPeriod(moved(place.period, 1, now))"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg></button>
        <button type="button" :aria-pressed="place.period.to === undefined" @click="setPeriod({ length: place.period.length })">Now</button>
      </div>
      <div role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom out" title="Zoom out" @click="setPeriod(zoomed(place.period, 2, center(), now))"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8h10" /></svg></button>
        <button type="button" aria-label="Zoom in" title="Zoom in. One can also drag over a part of the drawing" @click="setPeriod(zoomed(place.period, 0.5, center(), now))"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8h10M8 3v10" /></svg></button>
      </div>
      <p class="period">{{ pointed === undefined ? periodText(range.from, range.to) : exactText(pointed) }}</p>
    </div>

    <div v-if="place.shown.length === 0" class="empty">
      <p>Choose what to look at in the list of what has been recorded. Up to eight can be seen together.</p>
      <button v-if="!isListOpen" type="button" class="primary" @click="emit('choose')">Show the list</button>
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
        <HistoryDrawing
          v-model:pointed="pointed"
          :lanes="lanes"
          :from="range.from"
          :to="range.to"
          @mark="(from, to) => setPeriod(marked(from, to, now))"
          @zoom="(factor, around) => setPeriod(zoomed(place.period, factor, around, now))"
        />
      </div>
      <section v-if="outputs.some(({ look }) => look !== 'line')" class="card" aria-label="What happened">
        <h2 class="card-heading">What happened</h2>
        <p v-if="happened.length === 0">Nothing that is known, or so much that only the drawing shows it. Zoom in to see each of them.</p>
        <table v-else>
          <thead><tr><th>When</th><th>What</th><th>Of</th></tr></thead>
          <tbody>
            <tr v-for="({ at, until, output, text }, index) in listed" :key="index" @pointerenter="pointed = at" @pointerleave="pointed = undefined">
              <td class="when">{{ until === undefined ? exactText(at) : periodText(at, until) }}</td>
              <td>{{ text }}</td>
              <td><span class="swatch" :style="{ background: output.color }" aria-hidden="true" /> {{ output.label }} <small>{{ output.objectName }}</small></td>
            </tr>
          </tbody>
        </table>
        <p v-if="happened.length > listed.length"><button type="button" @click="showsAll = true">Show all {{ happened.length }}</button></p>
        <p v-if="isCut">There is more in this time than can be shown, and only the latest is here. Zoom in to see the rest.</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.browse {
  display: grid;
  gap: 0.85rem;
  grid-template-columns: minmax(0, 1fr);
}

p {
  margin: 0;
}

.controls {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
}

.controls [role="group"] {
  display: flex;
  gap: 0.25rem;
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
  gap: 1rem;
  justify-items: start;
  padding: 2rem 0;
}

/* Below each other and as wide as they can be, so that what is read does not move when the numbers change. */
.outputs {
  display: grid;
  gap: 0 1.5rem;
  grid-template-columns: repeat(auto-fill, minmax(min(24rem, 100%), 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.outputs li {
  align-items: center;
  border-bottom: 1px solid var(--f1-line);
  display: grid;
  gap: 0.6rem;
  grid-template-columns: auto minmax(0, 1fr) minmax(0, auto) auto;
  min-height: 2.8rem;
}

.what {
  display: grid;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  font-size: 0.75rem;
}

.reading {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  overflow-wrap: anywhere;
  text-align: right;
}

.swatch {
  border-radius: 0.25rem;
  display: inline-block;
  height: 0.8rem;
  width: 0.8rem;
}

.remove {
  min-width: var(--f1-control);
  padding: 0;
}

.drawn {
  padding: 0.75rem;
}

section > p {
  color: var(--f1-quiet);
  padding: 0.75rem 1rem;
}

td {
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

th:first-child,
td:first-child {
  padding-left: 1rem;
}

tbody tr:hover {
  background: var(--f1-raised);
}

tbody tr:last-child td {
  border-bottom: none;
}

@media (max-width: 700px) {
  .controls [role="group"]:first-child {
    flex-basis: 100%;
  }

  .controls [role="group"]:first-child button {
    flex: 1;
    padding-inline: 0.25rem;
  }
}
</style>

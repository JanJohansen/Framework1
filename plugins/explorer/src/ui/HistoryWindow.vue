<script setup lang="ts">
/**
 * The history of one output of the selected object, in a wide window over the page. What it shows is in the web address, so `place` comes from there,
 * and `change` asks for another one. Below it is how the output is recorded.
 */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { addressOfOutput } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import HistoryBand from "./HistoryBand.vue";
import HistoryGraph from "./HistoryGraph.vue";
import HistoryRecording from "./HistoryRecording.vue";
import HistoryTable from "./HistoryTable.vue";
import { earlierThan, lookOf, happeningsOf, laterThan, notRecorded, periodOf, rangeLengths, rowsOf, spansOf, unknownIn, type HistoryPlace, type HistoryRange } from "./history.ts";
import { textOf, type PortLine } from "./object-details.ts";
import { periodText } from "./time.ts";
import { useHistory } from "./use-history.ts";

const { id, port, place, choices, canChange } = defineProps<{
  /** The ID of the object. */
  id: string;
  objectName: string;
  port: Pick<PortLine, "name" | "label" | "isEvent" | "valueType" | "choices" | "unit" | "recording">;
  place: HistoryPlace;
  /** What administrators have chosen to record of the object. */
  choices: Readonly<Record<string, string>>;
  /** Whether this is an administrator. */
  canChange: boolean;
}>();
const emit = defineEmits<{ change: [place: HistoryPlace]; close: []; showPolicy: [id: string] }>();

const { shown, isLoading, failure, reload } = useHistory(useF1(), addressOfOutput(id, port.name), () => place);

/** The history says it too, since there can be history of an output that nobody describes any more. */
const isEvent = computed(() => port.isEvent || shown.value?.history.portType === "event");
const look = computed(() => lookOf({ ...port, isEvent: isEvent.value }, shown.value?.history.entries ?? []));
const spans = computed(() => (shown.value && !isEvent.value ? spansOf(shown.value.history.entries, shown.value.from, shown.value.to) : []));
const rows = computed(() => {
  if (!shown.value) return [];
  const { history, from, to } = shown.value;
  return isEvent.value ? happeningsOf(history.entries, from, to) : rowsOf(spans.value, unknownIn(spans.value, from, to));
});
/**
 * Whether there is something to show. What is not recorded has only its latest value, and a graph of that is of use only when it has lasted for a
 * good part of the period.
 */
const hasContent = computed(() => {
  if (!shown.value) return false;
  const { from, to, history } = shown.value;
  const known = rows.value.filter((row) => "value" in row || "compacted" in row);
  if (history.recording !== notRecorded || isEvent.value || known.length > 1) return known.length > 0;
  return known.some((row) => row.to - row.from > (to - from) / 20);
});
const possible = computed(() => [...(port.choices?.keys() ?? [])]);
const valueText = (value: unknown) => (isEvent.value && value === null ? "Happened" : (port.choices?.get(value) ?? textOf(value)));

const showsTable = ref(false);
const ranges = Object.keys(rangeLengths) as HistoryRange[];
const nameOfRange = (range: HistoryRange) => range.charAt(0).toUpperCase() + range.slice(1);
/** What the arrows count from. The clock of the server is known when the first history is there. */
const now = () => (place.to === undefined ? (shown.value?.to ?? Date.now()) : Date.now());
const period = computed(() => (place.to !== undefined ? periodOf(place, place.to) : (shown.value ?? periodOf(place, Date.now()))));

const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
// Then the focus returns to the button that opened it, also when the user has gone back.
onBeforeUnmount(() => window.value?.close());
</script>

<template>
  <dialog ref="window" class="card" aria-labelledby="history-title" @close="emit('close')" @click.self="window!.close()">
    <div class="inside">
      <header>
        <h2 id="history-title">{{ port.label }} <small>{{ objectName }}</small></h2>
        <button type="button" class="quiet close" aria-label="Close" title="Close" @click="window!.close()">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
        </button>
      </header>
      <div class="controls">
        <div class="ranges" role="group" aria-label="How much">
          <button v-for="range in ranges" :key="range" type="button" :aria-pressed="place.range === range" @click="emit('change', { ...place, range })">{{ nameOfRange(range) }}</button>
        </div>
        <div class="moving" role="group" aria-label="When">
          <button type="button" :aria-label="`One ${place.range} back`" :title="`One ${place.range} back`" @click="emit('change', earlierThan(place, now()))">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>
          </button>
          <button type="button" :disabled="place.to === undefined" :aria-label="`One ${place.range} forward`" :title="`One ${place.range} forward`" @click="emit('change', laterThan(place, now()))">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>
          </button>
          <button type="button" :aria-pressed="place.to === undefined" @click="emit('change', { port: place.port, range: place.range })">Now</button>
        </div>
        <button v-if="look !== 'list'" type="button" class="as-table" :aria-pressed="showsTable" @click="showsTable = !showsTable">Table</button>
      </div>
      <p class="period">{{ periodText(period.from, period.to) }}</p>

      <div class="shown" :class="{ waiting: isLoading && shown, low: !hasContent || (look === 'band' && !showsTable) }" :aria-busy="isLoading">
        <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
        <p v-else-if="!shown">Loading …</p>
        <p v-else-if="!hasContent">{{ shown.history.recording === notRecorded ? "Nothing has been recorded in this time." : isEvent ? "It has not happened in this time, as far as F1 knows." : "Nothing is known of this time." }}</p>
        <HistoryTable v-else-if="look === 'list' || showsTable" :rows="rows" :look="look" :is-event="isEvent" :unit="port.unit" :text-of="valueText" />
        <HistoryGraph v-else-if="look === 'graph'" :spans="spans" :from="shown.from" :to="shown.to" :unit="port.unit" :label="`Graph of ${port.label}`" />
        <HistoryBand v-else :spans="spans" :from="shown.from" :to="shown.to" :choices="possible" :text-of="valueText" :label="`${port.label} over time`" />
        <p v-if="shown?.history.isCut && hasContent" class="cut">Only the latest {{ shown.history.entries.length }} are shown.</p>
      </div>
      <HistoryRecording
        v-if="shown"
        :id="id"
        :port="port"
        :look="look"
        :recording="shown.history.recording"
        :choices="choices"
        :can-change="canChange"
        @changed="reload"
        @show-policy="(policy) => emit('showPolicy', policy)"
      />
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: 0 1rem 4rem #0009;
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  max-width: none;
  overflow: auto;
  padding: 0;
  width: min(72rem, 100vw - 2rem);
}

dialog::backdrop {
  background: #0008;
}

.inside {
  padding: 1rem 1.25rem 1.25rem;
}

header {
  align-items: start;
  display: flex;
  gap: 1rem;
  justify-content: space-between;
}

h2 {
  color: var(--f1-text);
  font-size: 1.25rem;
  margin: 0;
  overflow-wrap: anywhere;
}

h2 small {
  color: var(--f1-quiet);
  font-size: 0.9rem;
  font-weight: normal;
  margin-left: 0.4rem;
}

.close {
  align-items: center;
  display: flex;
  flex: none;
  justify-content: center;
  min-width: var(--f1-control);
  padding: 0;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 1.8;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  margin-top: 0.75rem;
}

.ranges,
.moving {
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

.as-table {
  margin-left: auto;
}

.period {
  color: var(--f1-quiet);
  font-variant-numeric: tabular-nums;
  margin: 0.6rem 0 1rem;
}

/* As high as a graph, so that the window does not jump when it has been fetched. */
.shown {
  max-height: 60dvh;
  min-height: 21.5rem;
  overflow: auto;
  transition: opacity 0.15s;
}

.low {
  min-height: 11rem;
}

.shown p {
  margin: 0;
}

.waiting {
  opacity: 0.5;
}

.failure {
  color: var(--f1-bad);
}

.shown .cut {
  color: var(--f1-quiet);
  margin-top: 0.75rem;
}

@media (max-width: 700px) {
  dialog {
    border: none;
    border-radius: 0;
    height: 100dvh;
    margin: 0;
    max-height: none;
    width: 100vw;
  }

  .inside {
    padding: 0.75rem;
  }

  .ranges {
    flex-basis: 100%;
  }

  .ranges button {
    flex: 1;
    padding-inline: 0.25rem;
  }

  .shown {
    max-height: none;
  }
}
</style>

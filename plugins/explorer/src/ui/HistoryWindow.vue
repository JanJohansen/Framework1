<script setup lang="ts">
/**
 * The history of one output of the selected object, in a wide window over the page. What it shows is in the web address, so `place` comes from there,
 * and `change` asks for another one. Below it is how the output is recorded.
 */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { addressOfOutput, periodText, type RecordingChoices } from "@f1/sdk";
import { HistoryLink } from "@f1/history-sdk";
import { useF1, useIsOffered } from "@f1/sdk/vue";
import HistoryPicture from "./HistoryPicture.vue";
import HistoryRecording from "./HistoryRecording.vue";
import { earlierThan, laterThan, periodOf, pictureOf, rangeLengths, type HistoryPlace, type HistoryPort, type HistoryRange } from "./history.ts";
import { useHistory } from "./use-history.ts";

const { id, port, place, types, choices, canChange } = defineProps<{
  /** The ID of the object. */
  id: string;
  objectName: string;
  port: HistoryPort;
  place: HistoryPlace;
  /** The types of the object. */
  types: readonly string[];
  /** What administrators have chosen to record of the object. */
  choices: RecordingChoices;
  /** Whether this is an administrator. */
  canChange: boolean;
}>();
const emit = defineEmits<{ change: [place: HistoryPlace]; close: []; showPolicy: [id: string] }>();

const { shown, isLoading, failure, reload } = useHistory(useF1(), () => addressOfOutput(id, port.name), () => place);

const picture = computed(() => pictureOf(port, shown.value));

const showsTable = ref(false);
/** The browser of the History plugin, if there is one. */
const hasBrowser = useIsOffered(HistoryLink);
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
        <button v-if="picture.look !== 'list'" type="button" class="as-table" :aria-pressed="showsTable" @click="showsTable = !showsTable">Table</button>
        <div v-if="hasBrowser" class="to-browser"><HistoryLink :object="id" :output="port.name" :length="rangeLengths[place.range]" :to="place.to" /></div>
      </div>
      <p class="period">{{ periodText(period.from, period.to) }}</p>

      <div class="shown" :class="{ waiting: isLoading && shown, low: !picture.hasContent || (picture.look === 'band' && !showsTable) }" :aria-busy="isLoading">
        <HistoryPicture :port="port" :shown="shown" :picture="picture" :failure="failure" :as-table="showsTable" />
      </div>
      <HistoryRecording
        v-if="shown"
        :id="id"
        :port="port"
        :types="types"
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
  box-shadow: var(--f1-shadow-dialog);
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  max-width: none;
  overflow: auto;
  padding: 0;
  width: min(72rem, 100vw - 2rem);
}

dialog::backdrop {
  background: var(--f1-shade);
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

.as-table,
.controls > .to-browser:nth-child(3) {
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

.waiting {
  opacity: 0.5;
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

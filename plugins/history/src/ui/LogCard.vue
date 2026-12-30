<script setup lang="ts">
/** The log below the drawing: each event and each change, in as little room as possible. Numbers are only there when one asks for them. It can be saved as a file. */
import { momentText, periodText } from "@f1/sdk";
import { computed, ref, watch } from "vue";
import { isSummedUp, logOf, type DrawnOutput } from "./drawing.ts";
import { csvOf, fileNameOf, jsonLinesOf } from "./log-file.ts";
import { saveFile } from "./save-file.ts";

const { outputs, from, to } = defineProps<{ outputs: readonly DrawnOutput[]; from: number; to: number; /** Whether F1 has left out older entries. */ isCut: boolean }>();
/** The moment that is pointed at, which the drawing shows. */
const pointed = defineModel<number>("pointed");
/** Whether numbers are in the log too. */
const logsNumbers = defineModel<boolean>("logsNumbers", { required: true });

/** Drawing thousands of lines each time something happens would be slow. */
const listedAtOnce = 100;

const log = computed(() => logOf(outputs, from, logsNumbers.value));
const hasNumbers = computed(() => outputs.some(({ look }) => look === "line"));
const leavesOutNumbers = computed(() => hasNumbers.value && !logsNumbers.value);
const showsAll = ref(false);
watch(() => outputs.map(({ address }) => address).join(), () => (showsAll.value = false));
const listed = computed(() => (showsAll.value ? log.value : log.value.slice(0, listedAtOnce)));
const summedUp = computed(() => outputs.filter(isSummedUp).map(({ label, objectName }) => `${label} of ${objectName}`));

const saveCsv = () => saveFile(fileNameOf(from, to, "csv"), csvOf(log.value), "text/csv");
const saveJsonLines = () => saveFile(fileNameOf(from, to, "jsonl"), jsonLinesOf(log.value), "application/jsonl");
</script>

<template>
  <section class="card log" aria-label="Log">
    <h2 class="card-heading">
      <span class="title">Log</span>
      <label v-if="hasNumbers" title="Each change of a number is in the log and in its files too"><input v-model="logsNumbers" type="checkbox" /> Numbers</label>
      <button type="button" :disabled="log.length === 0" title="Save the log as JSON Lines" @click="saveJsonLines">Export JSONL</button>
      <button type="button" :disabled="log.length === 0" title="Save the log as CSV, for a spreadsheet" @click="saveCsv">Export CSV</button>
    </h2>
    <p v-if="isCut">There is more in this time than can be shown, and only the latest is here. Zoom in to see the rest.</p>
    <p v-if="summedUp.length > 0">Not every change is here, since there are too many or they are old: {{ summedUp.join(", ") }}. The drawing shows them summed up, and zooming in can bring them back.</p>
    <p v-if="log.length === 0 && summedUp.length === 0">{{ leavesOutNumbers ? "Numbers are left out, and nothing else that is known happened in this time." : "Nothing that is known happened in this time." }}</p>
    <table v-if="log.length > 0">
      <thead><tr><th>Time</th><th>Object</th><th class="port">Port</th><th>Value</th></tr></thead>
      <tbody>
        <tr v-for="({ at, until, output, text }, index) in listed" :key="index" @pointerenter="pointed = at" @pointerleave="pointed = undefined">
          <td class="time">{{ until === undefined ? momentText(at) : periodText(at, until) }}</td>
          <td>{{ output.objectName }}</td>
          <td class="port"><span class="swatch" :style="{ background: output.color }" aria-hidden="true" />{{ output.label }}</td>
          <td class="value">{{ text }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="log.length > listed.length"><button type="button" @click="showsAll = true">Show all {{ log.length }}</button></p>
  </section>
</template>

<style scoped>
.title {
  flex: 1;
}

.card-heading label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 1.5);
}

.card-heading label,
.card-heading button {
  font-size: var(--f1-text-small);
  font-weight: normal;
}

p {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  margin: 0;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
}

table {
  font-size: var(--f1-text-small);
  line-height: 1.3;
  width: 100%;
}

th,
td {
  overflow-wrap: break-word;
  padding: calc(var(--f1-step) * 0.5) calc(var(--f1-step) * 2);
  vertical-align: baseline;
}

th:first-child,
td:first-child {
  padding-left: calc(var(--f1-step) * 4);
}

/* Only as wide as it must be, so that the rest is left for the names and the value. */
.time {
  color: var(--f1-quiet);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  width: 1%;
}

.value {
  font-weight: 600;
  overflow-wrap: anywhere;
}

/* The mark has a place of its own, so that a long name does not go below it. */
.port {
  padding-left: calc(var(--f1-step) * 5.5);
  position: relative;
}

.swatch {
  border-radius: calc(var(--f1-radius) / 2);
  height: 0.6rem;
  left: 0.4rem;
  position: absolute;
  top: 0.35rem;
  width: 0.6rem;
}

tbody tr:hover {
  background: var(--f1-raised);
}

tbody tr:last-child td {
  border-bottom: none;
}

@media (max-width: 700px) {
  th,
  td {
    padding-inline: var(--f1-step);
  }

  .port {
    padding-left: calc(var(--f1-step) * 5);
  }

  th:first-child,
  td:first-child {
    padding-left: calc(var(--f1-step) * 2.5);
  }

}
</style>

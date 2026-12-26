<script setup lang="ts">
/** The history as text, with the latest first. It is how events and texts are shown, and the other way to read a graph or a band. */
import { momentText, periodText } from "@f1/sdk";
import { computed } from "vue";
import { durationText, numbersOf, numberText, valuesOf, type HistoryLook, type Period, type Span } from "./history.ts";

const { rows, look, isEvent, unit, textOf } = defineProps<{
  rows: readonly (Span | Period)[];
  look: HistoryLook;
  isEvent: boolean;
  unit?: string;
  textOf: (value: unknown) => string;
}>();

const isKnown = (row: Span | Period): row is Span => "value" in row || "compacted" in row;
/** Only the numbers of a compacted entry have a lowest and a highest. */
const hasRange = computed(() => look === "graph" && rows.some((row) => "compacted" in row));

function valueText(row: Span): string {
  if ("value" in row) return textOf(row.value);
  const numbers = numbersOf(row);
  if (numbers) return numberText(numbers.average, 3);
  if (row.compacted.durations) return valuesOf(row).map(({ value, duration }) => `${textOf(value)}: ${durationText(duration)}`).join(", ");
  return row.compacted.count === 1 ? "Once" : `${row.compacted.count} times`;
}
/** An event has no length, but the time in which nobody could hear it has. */
const whenText = (row: Span | Period) => (row.from === row.to ? momentText(row.from) : isEvent ? periodText(row.from, row.to) : momentText(row.from));
</script>

<template>
  <table>
    <thead>
      <tr>
        <th>{{ isEvent ? "When" : "From" }}</th>
        <th>{{ isEvent ? "What" : hasRange ? "Average" : "Value" }}{{ unit && ` (${unit})` }}</th>
        <template v-if="hasRange">
          <th>Lowest</th>
          <th>Highest</th>
        </template>
        <th v-if="!isEvent">For</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in rows" :key="`${row.from}-${row.to}`" :class="{ unknown: !isKnown(row) }">
        <td>{{ whenText(row) }}</td>
        <template v-if="isKnown(row)">
          <td>{{ valueText(row) }}</td>
          <template v-if="hasRange">
            <td>{{ numbersOf(row)?.min }}</td>
            <td>{{ numbersOf(row)?.max }}</td>
          </template>
        </template>
        <td v-else :colspan="hasRange ? 3 : 1">{{ isEvent ? "F1 could not hear it" : "Nothing is known" }}</td>
        <td v-if="!isEvent">{{ durationText(row.to - row.from) }}</td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
table {
  font-variant-numeric: tabular-nums;
}

th {
  background: var(--f1-card);
  position: sticky;
  top: 0;
}

td {
  overflow-wrap: anywhere;
}

.unknown {
  color: var(--f1-quiet);
  font-style: italic;
}
</style>

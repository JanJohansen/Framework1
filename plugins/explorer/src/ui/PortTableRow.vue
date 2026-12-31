<script setup lang="ts">
/** A row of `PortTable`. A call has its arguments beside its name, or below it when there is little room. What does not fit in a cell, such as an error, is below them with the whole width. */
import { computed, ref } from "vue";
import { standardTypeOf, type AnyValueType } from "@f1/sdk";
import { VideoPicture } from "@f1/sdk/vue";
import CallCell from "./CallCell.vue";
import DayButton from "./DayButton.vue";
import DescribedName from "./DescribedName.vue";
import EarlierEvents from "./EarlierEvents.vue";
import InputCell from "./InputCell.vue";
import MeasuredTime from "./MeasuredTime.vue";
import OutputValue from "./OutputValue.vue";
import type { PortRow } from "./port-rows.ts";
import { useShownObject } from "./use-shown-object.ts";

const { row } = defineProps<{ row: PortRow }>();
const shown = useShownObject();
const isVideo = computed(() => row.output?.streamText !== undefined && row.output.valueType !== undefined && standardTypeOf(row.output.valueType as AnyValueType).type === "video@1");
/** A camera runs only when somebody asks to see it. */
const showsVideo = ref(false);
</script>

<template>
  <div class="port" role="row" :class="{ dimmed: !row.isPresent || !shown.object.online }">
    <span class="what" role="rowheader"><DescribedName :name="row.label" :description="row.description" /></span>
    <div v-if="row.input?.streamText !== undefined" class="in stream" role="cell">{{ row.input.streamText }}</div>
    <InputCell v-else-if="row.input" class="in" :input="row.input" :has-output="row.output !== undefined" />
    <CallCell v-else-if="row.call" class="in" :call="row.call" />
    <div v-else class="in" role="cell" aria-label="No input" />
    <div v-if="row.output?.streamText !== undefined" class="out stream" role="cell">{{ row.output.streamText }} <button v-if="isVideo" type="button" :aria-pressed="showsVideo" @click="showsVideo = !showsVideo">{{ showsVideo ? "Hide" : "Show" }}</button></div>
    <template v-else-if="row.output">
      <div class="out" role="cell"><OutputValue :port="row.output" /></div>
      <div class="wide" role="cell"><DayButton v-if="row.output.isPresent" :port="row.output" /></div>
      <div class="wide time" role="cell"><MeasuredTime v-if="row.output.isPresent" :port="row.output" /></div>
      <EarlierEvents v-if="row.output.isEvent" :port="row.output" />
    </template>
    <div v-else class="out" role="cell" aria-label="No output" />
    <div v-if="isVideo && showsVideo" class="video" role="cell"><VideoPicture :address="`${shown.object.id}:outputs.${row.output!.name}`" :label="`${row.label} of ${shown.object.name ?? shown.object.id}`" /></div>
  </div>
</template>

<style scoped>
/* Descriptions and menus are placed in the row, see DescribedName and ColorControl. */
.port {
  align-items: center;
  column-gap: calc(var(--f1-step) * 2.5);
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  min-height: max(2.25rem, var(--f1-control));
  padding: 0 calc(var(--f1-step) * 3);
  position: relative;
}

/* The cells of an input and a call have more than one root, which the styles of a parent only reach as deep. */
.what,
.port > :deep(.in),
.out,
.wide {
  grid-row: 1;
  min-width: 0;
}

.what {
  overflow-wrap: anywhere;
}

.port > :deep(.in) {
  grid-column: 2;
}

/* It has nothing that comes out, so it has that room too. */
.port > :deep(.call) {
  grid-column: 2 / -1;
}

.port > :deep(.call.has-arguments) {
  grid-column: 1 / -1;
  grid-row: 2;
}

/* The names of the call and of its arguments are on one line. */
.port:has(> .has-arguments) {
  align-items: start;
  padding-block: calc(var(--f1-step) * 2);
  row-gap: calc(var(--f1-step) * 1.5);
}

.port:has(> .has-arguments) > .what {
  grid-column: 1 / -1;
}

.out {
  font-variant-numeric: tabular-nums;
  font-weight: 650;
  grid-column: 3;
  overflow-wrap: anywhere;
  text-align: right;
  white-space: pre-line;
}

/* What is in a stream, in words, since it has no value. */
.stream {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: normal;
}

.video {
  aspect-ratio: 16 / 9;
  grid-column: 1 / -1;
  margin-block: calc(var(--f1-step) * 2);
  max-width: 40rem;
  min-width: 0;
}

.wide {
  display: none;
}

.time {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

/* The components of the cells have a part below them too. */
.port > :deep(.below) {
  grid-column: 1 / -1;
  min-width: 0;
}

/* The quiet colour, which can still be read, instead of being faded. */
.dimmed :is(.what, .out) {
  color: var(--f1-quiet);
}

/* What is open in a row is above the rows below it. */
.port:has(details[open], :hover, :focus) {
  z-index: 1;
}

@container object (min-width: 44rem) {
  .port {
    column-gap: calc(var(--f1-step) * 4);
    padding-inline: calc(var(--f1-step) * 4);
  }

  .port:has(> .has-arguments) > .what {
    grid-column: 1;
  }

  .port > :deep(.call.has-arguments) {
    grid-column: 2 / -1;
    grid-row: 1;
  }

  .out {
    grid-column: 3;
    text-align: left;
  }

  .wide {
    display: block;
    grid-column: 4;
  }

  .time {
    grid-column: 5;
  }
}
</style>

<script setup lang="ts">
/** A row of `PortTable`. What does not fit in a cell, such as the arguments of a call or an error, is below them with the whole width. */
import CallCell from "./CallCell.vue";
import DayButton from "./DayButton.vue";
import DescribedName from "./DescribedName.vue";
import EarlierEvents from "./EarlierEvents.vue";
import InputCell from "./InputCell.vue";
import MeasuredTime from "./MeasuredTime.vue";
import OutputValue from "./OutputValue.vue";
import type { PortRow } from "./port-rows.ts";
import { useShownObject } from "./use-shown-object.ts";

defineProps<{ row: PortRow }>();
const shown = useShownObject();
</script>

<template>
  <div class="port" role="row" :class="{ dimmed: !row.isPresent || !shown.object.online, 'only-in': !row.output, 'only-out': !row.input && !row.call }">
    <span class="what" role="rowheader"><DescribedName :name="row.label" :description="row.description" /></span>
    <InputCell v-if="row.input" class="in" :input="row.input" :has-output="row.output !== undefined" />
    <CallCell v-else-if="row.call" class="in" :call="row.call" />
    <template v-if="row.output">
      <div class="out" role="cell"><OutputValue :port="row.output" /></div>
      <div class="wide" role="cell"><DayButton v-if="row.output.isPresent" :port="row.output" /></div>
      <div class="wide time" role="cell"><MeasuredTime v-if="row.output.isPresent" :port="row.output" /></div>
      <EarlierEvents v-if="row.output.isEvent" :port="row.output" />
    </template>
  </div>
</template>

<style scoped>
/* Descriptions and menus are placed in the row, see DescribedName and ColorControl. */
.port {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  column-gap: 0.6rem;
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  min-height: 2.6rem;
  padding: 0.15rem 0.8rem;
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
  font-weight: 550;
  overflow-wrap: anywhere;
}

.port > :deep(.in) {
  grid-column: 2;
}

/* What is alone in its row can use the place of the other. */
.only-in > :deep(.in) {
  grid-column: 2 / 4;
}

.out {
  font-variant-numeric: tabular-nums;
  grid-column: 3;
  overflow-wrap: anywhere;
  text-align: right;
  white-space: pre-line;
}

.only-out .out {
  grid-column: 2 / 4;
}

.wide {
  display: none;
}

.time {
  color: var(--f1-quiet);
  font-size: 0.75rem;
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
    column-gap: 1rem;
    padding-inline: 1rem;
  }

  .only-in > :deep(.in) {
    grid-column: 2;
  }

  .out,
  .only-out .out {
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

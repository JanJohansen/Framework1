<script setup lang="ts">
/**
 * The ports of the selected object, in a card for what can be controlled, one for what is only read, and one for the settings. What goes in is on the left and
 * what comes out on the right, as on a node in a flow, with one row for an input and an output with the same name. In a card where nothing goes in, what comes out has that room too. With little room, the last day and when it
 * was measured are left out. It is `PortTable` for the plugins, which can choose the ports, and they are then in one card.
 */
import { computed } from "vue";
import { groupsOf, rowsOf, type PortRow } from "./port-rows.ts";
import PortTableRow from "./PortTableRow.vue";
import { useShownObject } from "./use-shown-object.ts";

const { ports } = defineProps<{ /** The names of those that are shown, in this order. All of them when it is left out. */ ports?: readonly string[] }>();
const shown = useShownObject();
/** A plugin that has chosen the ports has also chosen their order, so they are not grouped then. */
const groups = computed(() => {
  const all = rowsOf(shown);
  return ports === undefined ? groupsOf(all) : [{ title: undefined, rows: ports.flatMap((name) => all.filter(({ input, output, call }) => (input ?? output ?? call)!.name === name)) }];
});
const hasInputs = (rows: readonly PortRow[]) => rows.some(({ input }) => input);
const onlyReads = (rows: readonly PortRow[]) => rows.every(({ input, call }) => !input && !call);
</script>

<template>
  <div class="tables">
    <div v-for="{ title, rows } in groups" :key="title ?? ''" class="card table" :class="{ 'only-reads': onlyReads(rows) }" role="table" :aria-label="title ?? 'Ports'">
      <div class="head" role="row">
        <strong role="columnheader">{{ title ?? "Property" }}</strong>
        <span role="columnheader" aria-label="Input">{{ hasInputs(rows) ? "Input" : "" }}</span>
        <span role="columnheader" aria-label="Output">{{ rows.some(({ output }) => output) ? "Output" : "" }}</span>
        <span role="columnheader" class="wide" aria-label="Last day">{{ rows.some(({ output }) => output) ? "Last day" : "" }}</span>
        <span role="columnheader" class="wide" aria-label="Measured">{{ rows.some(({ output }) => output) ? "Measured" : "" }}</span>
      </div>
      <PortTableRow v-for="row in rows" :key="row.key" :row="row" />
    </div>
  </div>
</template>

<style scoped>
.tables {
  display: grid;
  gap: calc(var(--f1-step) * 3);
}

/* The rows have their columns from here, so that they are the same in all of them, and in all the cards. */
.table {
  align-content: start;
  padding-bottom: calc(var(--f1-step) * 1.5);
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 35%) minmax(0, 25.5%);
}

.head {
  align-items: center;
  color: var(--f1-quiet);
  column-gap: calc(var(--f1-step) * 2.5);
  display: grid;
  font-size: var(--f1-text-small);
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  min-height: 2.2rem;
  padding: 0 calc(var(--f1-step) * 3);
}

.head > :nth-child(3) {
  text-align: right;
}

/* A long text has room there, and is right beside its name. */
.only-reads > .head > :nth-child(2) {
  display: none;
}

.only-reads > .head > :nth-child(3),
.only-reads > :deep(.port > .out) {
  grid-column: 2 / 4;
}

.head strong {
  color: var(--f1-text);
  font-size: var(--f1-text-normal);
  font-weight: 650;
}

.wide {
  display: none;
}

/* The width is that of the object, which is narrow also on a wide screen when it is in the right panel. */
@container object (min-width: 44rem) {
  .table {
    grid-template-columns: minmax(8rem, 1fr) minmax(0, 17rem) minmax(0, 11rem) 8.5rem 6.5rem;
  }

  .head {
    column-gap: calc(var(--f1-step) * 4);
    padding-inline: calc(var(--f1-step) * 4);
  }

  .head > :nth-child(3) {
    text-align: left;
  }

  .wide {
    display: block;
  }
}
</style>

<script setup lang="ts">
/**
 * The ports of the selected object: what goes in on the left and what comes out on the right, as on a node in a flow, with one row for an input and an output
 * with the same name. With little room, the last day and when it was measured are left out. It is `PortTable` for the plugins, which can choose the ports.
 */
import { computed } from "vue";
import { groupsOf, rowsOf } from "./port-rows.ts";
import PortTableRow from "./PortTableRow.vue";
import { useShownObject } from "./use-shown-object.ts";

const { ports } = defineProps<{ /** The names of those that are shown, in this order. All of them when it is left out. */ ports?: readonly string[] }>();
const shown = useShownObject();
/** A plugin that has chosen the ports has also chosen their order, so there are no headings then. */
const groups = computed(() => {
  const all = rowsOf(shown);
  return ports === undefined ? groupsOf(all) : [{ title: undefined, rows: ports.flatMap((name) => all.filter(({ input, output, call }) => (input ?? output ?? call)!.name === name)) }];
});
</script>

<template>
  <div class="card table" role="table" aria-label="Ports">
    <div class="head" role="row">
      <span role="columnheader">Property</span><span role="columnheader">Inputs</span><span role="columnheader">Outputs</span><span role="columnheader" class="wide">Last day</span><span role="columnheader" class="wide">Measured</span>
    </div>
    <template v-for="{ title, rows } in groups" :key="title ?? ''">
      <div v-if="title" class="group" role="row"><span role="rowheader">{{ title }}</span></div>
      <PortTableRow v-for="row in rows" :key="row.key" :row="row" />
    </template>
  </div>
</template>

<style scoped>
/* The rows have their columns from here, so that they are the same in all of them. */
.table {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 35%) minmax(0, 25.5%);
}

.head {
  align-items: center;
  background: var(--f1-raised);
  border-radius: calc(0.7rem - 1px) calc(0.7rem - 1px) 0 0;
  column-gap: 0.6rem;
  display: grid;
  font-size: 0.8rem;
  font-weight: 650;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  min-height: 2.2rem;
  padding: 0 0.8rem;
}

.head > :nth-child(3) {
  text-align: right;
}

.group {
  align-items: center;
  background: color-mix(in srgb, var(--f1-raised) 55%, transparent);
  border-top: 1px solid var(--f1-line);
  display: flex;
  font-size: 0.8rem;
  font-weight: 650;
  grid-column: 1 / -1;
  min-height: 2rem;
  padding: 0 0.8rem;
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
    column-gap: 1rem;
    padding-inline: 1rem;
  }

  .group {
    padding-inline: 1rem;
  }

  .head > :nth-child(3) {
    text-align: left;
  }

  .wide {
    display: block;
  }
}
</style>

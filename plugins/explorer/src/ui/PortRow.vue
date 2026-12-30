<script setup lang="ts">
/**
 * One row in a card: a name at the left, and in the slot its value or control, at the right edge. The slot `below` has the whole width, for what does not fit
 * beside a name.
 */
import DescribedName from "./DescribedName.vue";

defineProps<{
  name: string;
  description?: string;
  /** Whether it cannot be used or is perhaps outdated. */
  dimmed?: boolean;
}>();
</script>

<template>
  <div class="port" :class="{ dimmed }">
    <span class="what"><DescribedName :name="name" :description="description" /><slot name="after-name" /></span>
    <div class="value"><slot /></div>
    <div v-if="$slots.below" class="below"><slot name="below" /></div>
  </div>
</template>

<style scoped>
/* Descriptions and menus are placed in the row, see DescribedName and ColorControl. */
.port {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  box-sizing: border-box;
  column-gap: calc(var(--f1-step) * 4);
  display: grid;
  grid-template-columns: minmax(5.5rem, 1fr) minmax(0, auto);
  min-height: 3.1rem;
  padding: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 4);
  position: relative;
}

.what {
  font-weight: 550;
  overflow-wrap: anywhere;
}

/* A long value is broken into lines, and one that has lines of its own keeps them. */
.value {
  display: grid;
  font-variant-numeric: tabular-nums;
  /* Never wider than the room there is, so that a control becomes narrower instead of sticking out. */
  grid-template-columns: minmax(0, auto);
  justify-content: end;
  justify-items: end;
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: right;
  white-space: pre-line;
}

/* The quiet colour, which can still be read, instead of being faded. */
.dimmed .what,
.dimmed .value {
  color: var(--f1-quiet);
}

/* What is open in a row is above the rows below it. */
.port:has(details[open], :hover, :focus) {
  z-index: 1;
}

.below {
  grid-column: 1 / -1;
  min-width: 0;
}

@media (max-width: 700px) {
  .port {
    padding-inline: calc(var(--f1-step) * 3);
  }
}
</style>

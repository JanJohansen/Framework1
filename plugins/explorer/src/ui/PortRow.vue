<script setup lang="ts">
/**
 * One row in a card of the selected object: a name at the left, and in the slot its value or control, at the right edge. The slot `below`
 * has the whole width, for what does not fit beside a name, such as the arguments of a call, and `action` is a small button at the very end.
 *
 * With `port`, a plugin can add something beside and below it.
 */
import type { PortInfo } from "@f1/explorer-sdk";
import { TemplateSlot } from "@f1/sdk/vue";
import DescribedName from "./DescribedName.vue";
import { useObjectSlots } from "./object-slots.ts";

const { port } = defineProps<{
  name: string;
  description?: string;
  /** Whether it cannot be used or is perhaps outdated. */
  dimmed?: boolean;
  port?: PortInfo;
}>();
const added = useObjectSlots();
</script>

<template>
  <div class="port" :class="{ dimmed, 'has-action': $slots.action }">
    <span class="what"><DescribedName :name="name" :description="description" /><slot name="after-name" /></span>
    <div class="value"><slot /></div>
    <TemplateSlot v-if="port && added.isFilled('besidePort', port)" as="div" class="beside" :content="added.find('besidePort')" :data="added.dataOf(port)" />
    <slot name="action" />
    <div v-if="$slots.below" class="below"><slot name="below" /></div>
    <TemplateSlot v-if="port && added.isFilled('belowPort', port)" as="div" class="below" :content="added.find('belowPort')" :data="added.dataOf(port)" />
  </div>
</template>

<style scoped>
/* Descriptions and menus are placed in the row, see DescribedName and ColorControl. */
.port {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  box-sizing: border-box;
  column-gap: 1rem;
  display: grid;
  grid-template-columns: minmax(5.5rem, 1fr) minmax(0, auto);
  min-height: 3.1rem;
  padding: 0.35rem 1rem;
  position: relative;
}

.has-action,
.port:has(> .beside) {
  grid-template-columns: minmax(5.5rem, 1fr) minmax(0, auto) auto;
}

.has-action:has(> .beside) {
  grid-template-columns: minmax(5.5rem, 1fr) minmax(0, auto) auto auto;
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

.below:empty {
  display: none;
}

.below {
  grid-column: 1 / -1;
  min-width: 0;
}

@media (max-width: 700px) {
  .port {
    padding-inline: 0.8rem;
  }
}
</style>

<script setup lang="ts">
/**
 * A section of the panel at the right: a card with a filled heading, so that one sees where it begins. The slot `actions` is for buttons in the heading. With
 * `flat`, the content reaches the edges, as a table does.
 */
defineProps<{ title: string; flat?: boolean }>();
</script>

<template>
  <section class="card" :aria-label="title">
    <h3 class="card-heading"><span>{{ title }}</span><slot name="actions" /></h3>
    <div :class="{ inside: !flat }"><slot /></div>
  </section>
</template>

<style scoped>
.card {
  min-width: 0;
}

.card-heading {
  flex-wrap: wrap;
  padding-inline: calc(var(--f1-step) * 3) calc(var(--f1-step) * 1.5);
}

.card-heading > span {
  flex: 1;
}

.card-heading :slotted(button) {
  font-size: var(--f1-text-small);
  min-height: 1.7rem;
  padding: 0 calc(var(--f1-step) * 2.5);
}

.inside {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 3);
}

@media (max-width: 700px), (pointer: coarse) {
  .card-heading :slotted(button) {
    min-height: var(--f1-control);
  }
}
</style>

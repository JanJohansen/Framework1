<script setup lang="ts">
/** A box with a title, around things that belong together. It is `Card` for the plugins. */
defineProps<{
  title: string;
  /** How many things are in it. */
  count?: number;
  /** Puts space around the content. Rows have their own, and reach the edges. */
  spaced?: boolean;
}>();
</script>

<template>
  <section class="card" :aria-label="title">
    <h3 class="card-heading"><slot name="symbol" />{{ title }}<span v-if="count !== undefined" class="count">{{ count }}</span></h3>
    <div v-if="spaced" class="spaced"><slot /></div>
    <slot v-else />
  </section>
</template>

<style scoped>
.count {
  background: var(--f1-surface);
  border-radius: 100vmax;
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: normal;
  min-width: 1.4rem;
  padding: 0 calc(var(--f1-step) * 1.5);
  box-sizing: border-box;
  text-align: center;
}

.spaced {
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4) calc(var(--f1-step) * 4);
}

/* What opens in a card, such as the menu of a colour, is above the cards after it. */
.card:has(details[open], :hover, :focus) {
  position: relative;
  z-index: 1;
}
</style>

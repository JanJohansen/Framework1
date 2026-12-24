<script setup lang="ts">
/** The box around the ports, with a title. It is `Card` for the plugins. */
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
    <h3><slot name="symbol" />{{ title }}<span v-if="count !== undefined" class="count">{{ count }}</span></h3>
    <div v-if="spaced" class="spaced"><slot /></div>
    <slot v-else />
  </section>
</template>

<style scoped>
h3 {
  align-items: center;
  display: flex;
  font-size: 1rem;
  font-weight: 600;
  gap: 0.5rem;
  margin: 0;
  padding: 0.65rem 1rem;
}

.count {
  background: var(--f1-raised);
  border-radius: 2rem;
  color: var(--f1-quiet);
  font-size: 0.75rem;
  font-weight: normal;
  min-width: 1.4rem;
  padding: 0 0.4rem;
  box-sizing: border-box;
  text-align: center;
}

.spaced {
  padding: 0.25rem 1rem 1rem;
}

/* What opens in a card, such as the menu of a colour, is above the cards after it. */
.card:has(details[open], :hover, :focus) {
  position: relative;
  z-index: 1;
}
</style>

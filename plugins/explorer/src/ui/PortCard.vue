<script setup lang="ts">
/** The box around the ports of one port type: its shape and colour, its title and how many there are, and the rows in the slot. */
import type { PortCard } from "./port-cards.ts";
import PortSymbol from "./PortSymbol.vue";

defineProps<{ card: PortCard }>();
</script>

<template>
  <section class="card" :aria-label="card.title">
    <h3><PortSymbol :port-type="card.portType" />{{ card.title }}<span class="count">{{ card.count }}</span></h3>
    <slot />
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

/* What opens in a card, such as the menu of a colour, is above the cards after it. */
.card:has(details[open], :hover, :focus) {
  position: relative;
  z-index: 1;
}
</style>

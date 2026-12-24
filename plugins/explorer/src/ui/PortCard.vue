<script setup lang="ts">
/** The box around the ports of one port type: its shape and colour, its title and how many there are, and the rows in the slot. */
import Card from "./building-blocks/Card.vue";
import type { PortCard } from "./port-cards.ts";
import PortSymbol from "./PortSymbol.vue";

defineProps<{ card: PortCard }>();
</script>

<template>
  <Card :title="card.title" :count="card.count">
    <template #symbol><PortSymbol :port-type="card.portType" /></template>
    <slot />
  </Card>
</template>

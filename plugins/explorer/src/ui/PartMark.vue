<script setup lang="ts">
// PROTOTYPE. The shapes and colours of the owner's drawings for the flow editor: a state is a circle, and an event a diamond.
import type { PartKind } from "./made-up.ts";
defineProps<{ kind: PartKind; isFilled?: boolean }>();
</script>

<template>
  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" stroke-width="1.6" :fill="isFilled ? 'currentColor' : 'none'" stroke="currentColor" :style="{ color: kind === 'event' ? 'var(--f1-warning)' : 'var(--f1-accent)', flex: 'none' }">
    <path v-if="kind === 'event'" d="M6 1l5 5-5 5-5-5z" /><circle v-else cx="6" cy="6" r="4.500" />
  </svg>
</template>

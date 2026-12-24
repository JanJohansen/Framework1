<script setup lang="ts">
/** The shape and colour of a port type, as in the flows: a circle for a state, a diamond for an event and a square for a call. */
defineProps<{ portType: "state" | "event" | "call" }>();
</script>

<template>
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke-width="2.4" :style="{ stroke: `var(--f1-${portType})` }" aria-hidden="true">
    <circle v-if="portType === 'state'" cx="10" cy="10" r="6" />
    <path v-else-if="portType === 'event'" d="M10 2.5 17.5 10 10 17.5 2.5 10z" />
    <rect v-else x="4" y="4" width="12" height="12" rx="1.5" />
  </svg>
</template>

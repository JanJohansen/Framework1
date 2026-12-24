<script setup lang="ts">
/** The shape and colour of a port type, as in the drawings of the flow editor. It is an outline, since nothing is linked to the port. */
defineProps<{ type: "state" | "event" | "call" | "stream" }>();
</script>
<template>
  <svg class="symbol" :class="`type-${type}`" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
    <circle v-if="type === 'state'" cx="10" cy="10" r="6" />
    <path v-else-if="type === 'event'" d="M10 2.5 17.5 10 10 17.5 2.5 10z" />
    <rect v-else-if="type === 'call'" x="4" y="4" width="12" height="12" rx="1.5" />
    <rect v-else x="6.5" y="2" width="7" height="16" rx="2" />
  </svg>
</template>

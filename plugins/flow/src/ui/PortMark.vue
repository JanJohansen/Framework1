<script setup lang="ts">
/**
 * The mark of a port, in the shape and the colour of what it is: a circle for a state, a diamond for an event, a square for a call and an upright bar
 * for a stream. An input that takes events has a tip on its left. It is an outline until it is linked, and then has the colour of the link.
 */
import type { PortType } from "./node-view.ts";

const { portType, side, linkedAs } = defineProps<{ portType: PortType; side: "input" | "output"; linkedAs?: PortType }>();
</script>

<template>
  <svg viewBox="-13 -13 26 26" width="26" height="26" stroke-width="2" stroke-linejoin="round" aria-hidden="true" :style="{ stroke: `var(--f1-${linkedAs ?? portType})`, fill: linkedAs ? `var(--f1-${linkedAs})` : 'var(--f1-card)' }">
    <rect v-if="portType === 'stream'" x="-5" y="-11" width="10" height="22" rx="3" />
    <path v-else-if="portType === 'event'" d="M0-9 9 0 0 9-9 0z" />
    <path v-else-if="portType === 'call'" d="M-2-7H7V7H-2L-10 0z" />
    <path v-else-if="side === 'input'" d="M0-7A7 7 0 0 1 0 7L-10 0z" />
    <circle v-else r="7" />
  </svg>
</template>

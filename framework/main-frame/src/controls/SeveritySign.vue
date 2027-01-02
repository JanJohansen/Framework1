<script setup lang="ts">
/** What the page provides for `SeveritySign` of the SDK. The shape of each severity is in the list of notification severities. */
import { computed } from "vue";
import { severityOf } from "@f1/sdk";

const { severity } = defineProps<{ severity: string; label?: string }>();
const described = computed(() => severityOf(severity));
</script>

<template>
  <svg class="severity-sign" data-frame viewBox="0 0 24 24" :data-severity="described.value" :role="label ? 'img' : undefined" :aria-label="label" :aria-hidden="label ? undefined : 'true'">
    <title v-if="label">{{ label }}</title>
    <path class="shape" :d="described.sign.shape" :style="{ fill: `var(${described.colour})` }" /><path class="mark" :d="described.sign.mark" />
  </svg>
</template>

<style scoped>
.severity-sign {
  display: block;
  flex: none;
  height: 1.4em;
  overflow: visible;
  width: 1.4em;
}

/* An edge in the colour of the frame keeps it apart from the icon that it is on. */
.shape {
  paint-order: stroke;
  stroke: var(--f1-frame);
  stroke-linejoin: round;
  stroke-width: 3;
}

.mark {
  fill: none;
  stroke: var(--f1-on-severity);
  stroke-linecap: round;
  stroke-width: 2.6;
}
</style>

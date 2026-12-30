<script setup lang="ts">
/** What the page provides for `LevelSign` of the SDK. The shape of each level is in the list of notification levels. */
import { computed } from "vue";
import { levelOf } from "@f1/sdk";

const { level } = defineProps<{ level: string; label?: string }>();
const described = computed(() => levelOf(level));
</script>

<template>
  <svg class="level-sign" data-frame viewBox="0 0 24 24" :data-level="described.value" :role="label ? 'img' : undefined" :aria-label="label" :aria-hidden="label ? undefined : 'true'">
    <title v-if="label">{{ label }}</title>
    <path class="shape" :d="described.sign.shape" :style="{ fill: `var(${described.colour})` }" /><path class="mark" :d="described.sign.mark" />
  </svg>
</template>

<style scoped>
.level-sign {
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
  stroke: var(--f1-on-level);
  stroke-linecap: round;
  stroke-width: 2.6;
}
</style>

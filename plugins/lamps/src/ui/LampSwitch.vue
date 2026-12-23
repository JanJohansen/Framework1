<script setup lang="ts">
/** The switch of a lamp, and what is under way. When the lamp cannot be switched, it says in words how the lamp is. */
import type { Lamp } from "./lamp.ts";
import { nameOf } from "./rooms.ts";
import { useLamp } from "./use-lamp.ts";

const { lamp } = defineProps<{ lamp: Lamp }>();
const { state, canSwitch, progress, ask } = useLamp(() => lamp);
</script>

<template>
  <span class="lamp-switch">
    <span v-if="progress" class="progress" role="status">{{ progress }}</span>
    <span v-if="!canSwitch || state === 'unknown'" class="state">{{ state }}</span>
    <!-- The click only asks. The switch moves when the lamp says that it has changed. -->
    <input
      v-if="canSwitch"
      type="checkbox"
      role="switch"
      :checked="state === 'on'"
      :indeterminate="state === 'unknown'"
      :aria-label="nameOf(lamp)"
      @click.prevent="ask({ on: state !== 'on' })"
    />
  </span>
</template>

<style scoped>
.lamp-switch {
  align-items: center;
  display: flex;
  flex: none;
  gap: 0.75rem;
}

.progress,
.state {
  color: var(--f1-quiet);
}

.progress {
  font-style: italic;
}
</style>

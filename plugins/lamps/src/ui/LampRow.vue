<script setup lang="ts">
/** A lamp in the list. Its name selects it. */
import LampProblems from "./LampProblems.vue";
import LampSwitch from "./LampSwitch.vue";
import type { Lamp } from "./lamp.ts";
import { nameOf } from "./rooms.ts";
import { useLamp } from "./use-lamp.ts";

const { lamp, isSelected } = defineProps<{ lamp: Lamp; isSelected: boolean }>();
const emit = defineEmits<{ select: [] }>();
const { state, brightness } = useLamp(() => lamp);
</script>

<template>
  <li :class="[state, { offline: !lamp.online, selected: isSelected }]">
    <div class="line">
      <button type="button" class="quiet name" :aria-current="isSelected || undefined" @click="emit('select')">{{ nameOf(lamp) }}</button>
      <span v-if="brightness !== undefined" class="brightness">{{ brightness }} %</span>
      <LampSwitch :lamp="lamp" />
    </div>
    <div class="problems"><LampProblems :lamp="lamp" /></div>
  </li>
</template>

<style scoped>
li {
  border-radius: var(--f1-radius);
}

.selected {
  background: var(--f1-selected);
}

.line {
  align-items: center;
  display: flex;
  gap: 0.75rem;
  padding: 0.15rem 0.5rem 0.15rem 0;
}

.name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: left;
}

.brightness,
.offline .name {
  color: var(--f1-quiet);
}

.problems {
  padding: 0 0.65rem;
}
</style>

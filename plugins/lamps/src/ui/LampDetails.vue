<script setup lang="ts">
/** Everything about the selected lamp, for the right panel. */
import { computed, shallowRef, watchEffect } from "vue";
import LampProblems from "./LampProblems.vue";
import LampSwitch from "./LampSwitch.vue";
import type { Lamp } from "./lamp.ts";
import { nameOf } from "./rooms.ts";
import { useLamp } from "./use-lamp.ts";

const { lamp } = defineProps<{ lamp: Lamp }>();
const { state, brightness, canDim, request, ask } = useLamp(() => lamp);
const rooms = computed(() => lamp.tags?.room?.join(", ") || "No room");

/** Where the user has moved the slider to, until it is released. The lamp can report something in the meantime. */
const moved = shallowRef<number>();
// It can disappear while it is being moved, and is then never released.
watchEffect(() => {
  if (!canDim.value) moved.value = undefined;
});

/** While a request is under way, the slider stays where it was released, so that the next key starts from there. */
const position = computed(() => moved.value ?? request.value?.brightness ?? (state.value === "off" ? 0 : (brightness.value ?? 0)));

function move(event: Event) {
  moved.value = (event.target as HTMLInputElement).valueAsNumber;
}

function release(event: Event) {
  moved.value = undefined;
  void ask({ brightness: (event.target as HTMLInputElement).valueAsNumber });
}
</script>

<template>
  <div class="line"><span>On</span><LampSwitch :lamp="lamp" /></div>
  <LampProblems :lamp="lamp" />
  <template v-if="canDim">
    <div class="line"><span>Brightness</span><span class="value">{{ position }} %</span></div>
    <input
      type="range"
      min="0"
      max="100"
      :value="position"
      :aria-label="`Brightness of ${nameOf(lamp)}`"
      :aria-valuetext="`${position} %`"
      @input="move"
      @change="release"
      @blur="moved = undefined"
    />
  </template>
  <div v-else-if="brightness !== undefined" class="line"><span>Brightness</span><span class="value">{{ brightness }} %</span></div>
  <h2>Room</h2>
  <p>{{ rooms }}</p>
  <h2>Types</h2>
  <p v-for="type in lamp.type" :key="type">{{ type }}</p>
  <h2>ID</h2>
  <p>{{ lamp.id }}</p>
</template>

<style scoped>
.line {
  align-items: center;
  display: flex;
  gap: 0.75rem;
  justify-content: space-between;
  min-height: var(--f1-control);
}

.value {
  color: var(--f1-quiet);
}

input {
  width: 100%;
}

p {
  margin: 0;
  overflow-wrap: anywhere;
}
</style>

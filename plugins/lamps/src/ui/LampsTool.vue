<script setup lang="ts">
/** An icon in the top bar that lists the lamps that are on, whichever view is open, so that they can be turned off. */
import { computed } from "vue";
import { ToolTemplate } from "@f1/sdk/vue";
import LampProblems from "./LampProblems.vue";
import LampSwitch from "./LampSwitch.vue";
import { isOn } from "./lamp.ts";
import { byName, nameOf } from "./rooms.ts";
import { useLamps } from "./use-lamps.ts";

const { all, isLoaded } = useLamps();
const lampsOn = computed(() => all.value.filter(isOn).sort(byName));
</script>

<template>
  <ToolTemplate title="Lamps that are on">
    <template #icon>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 4v7M7.500 7a7 7 0 1 0 9 0" /></svg>
    </template>
    <h2>Lamps that are on</h2>
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="lampsOn.length === 0">No lamps are on.</p>
    <ul v-else>
      <li v-for="lamp in lampsOn" :key="lamp.id">
        <div class="line"><span class="name">{{ nameOf(lamp) }}</span><LampSwitch :lamp="lamp" /></div>
        <LampProblems :lamp="lamp" />
      </li>
    </ul>
  </ToolTemplate>
</template>

<style scoped>
p,
ul {
  margin: 0;
}

ul {
  list-style: none;
  padding: 0;
}

.line {
  align-items: center;
  display: flex;
  gap: 1.5rem;
  justify-content: space-between;
}

.name {
  overflow-wrap: anywhere;
}
</style>

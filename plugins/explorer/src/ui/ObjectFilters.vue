<script setup lang="ts">
// PROTOTYPE. The left panel of Objects.
import { reactive } from "vue";
import { choices, choose, chosen, clear, isFiltered, ownerTitle } from "./catalogue.ts";
const whole = reactive(new Set<string>());
const most = 7;
</script>

<template>
  <button type="button" class="clear" :disabled="!isFiltered" @click="clear">Show all objects</button>
  <details v-for="{ name, key, values } in choices" :key="key" :open="['owner', 'type', 'room'].includes(key)">
    <summary>{{ name }}</summary>
    <button v-for="{ value, count } in whole.has(key) ? values : values.slice(0, most)" :key="value" type="button" class="quiet choice" :aria-pressed="!!chosen[key]?.includes(value)" @click="choose(key, value)"><span>{{ key === "owner" ? ownerTitle(value) : value }}</span><small>{{ count }}</small></button>
    <button v-if="values.length > most" type="button" class="quiet more" @click="whole.has(key) ? whole.delete(key) : whole.add(key)">{{ whole.has(key) ? "Fewer" : `${values.length - most} more` }}</button>
  </details>
</template>

<style scoped>
.clear { width: 100%; }
summary { color: var(--f1-quiet); cursor: pointer; font-size: 0.8rem; font-weight: 600; padding: 0.9rem 0 0.35rem; }
.choice { display: flex; gap: 0.5rem; justify-content: space-between; text-align: left; width: 100%; }
.choice span { overflow-wrap: anywhere; }
.choice[aria-pressed="true"] { background: var(--f1-selected); }
small { color: var(--f1-quiet); }
.more { color: var(--f1-accent); }
</style>

<script setup lang="ts">
import { computed } from "vue";
import type { light, Match } from "@f1/sdk";
import { nameOf } from "./rooms.ts";

const { lamp } = defineProps<{ lamp: Match<typeof light, "outputs.on" | "outputs.brightness" | "outputs.error"> }>();

/** A lamp does not have to say whether it is on. That must not look as if it were off. */
const state = computed(() => {
  const on = lamp.outputs.on?.value;
  return on === true ? "on" : on === false ? "off" : "unknown";
});

const brightness = computed(() => {
  const value = lamp.outputs.brightness?.value;
  return typeof value === "number" ? `${Math.round(value)} %` : undefined;
});

const errors = computed(() => lamp.outputs.error?.value ?? []);
</script>

<template>
  <li :class="[state, { offline: !lamp.online }]">
    <span class="name">{{ nameOf(lamp) }}</span>
    <span v-if="brightness" class="brightness">{{ brightness }}</span>
    <span class="state">{{ state }}</span>
    <span v-if="!lamp.online" class="outdated">May be outdated, since the plugin is not running</span>
    <span v-for="error in errors" :key="error" class="error">{{ error }}</span>
  </li>
</template>

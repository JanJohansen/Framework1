<script setup lang="ts">
/** What the user must know about a lamp that does not work as it should. It is nothing at all for one that does. */
import type { Lamp } from "./lamp.ts";
import { useLamp } from "./use-lamp.ts";

const { lamp } = defineProps<{ lamp: Lamp }>();
const { errors } = useLamp(() => lamp);
</script>

<template>
  <p v-if="!lamp.online" class="outdated">May be outdated, since the plugin is not running</p>
  <p v-for="error in errors" :key="error" class="error">{{ error }}</p>
</template>

<style scoped>
p {
  font-size: 0.8rem;
  margin: 0 0 0.35rem;
  overflow-wrap: anywhere;
}

.outdated {
  color: var(--f1-quiet);
}

.error {
  color: var(--f1-bad);
}
</style>

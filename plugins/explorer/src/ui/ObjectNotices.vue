<script setup lang="ts">
/** What matters more than the values of the selected object: that it is offline, and the errors that it reports. */
import { useShownObject } from "./use-shown-object.ts";

const shown = useShownObject();
</script>

<template>
  <p v-if="!shown.object.online" class="notice" role="status">The object is offline, so its values may be outdated.</p>
  <section v-if="shown.errors.length > 0" aria-label="Errors" class="errors">
    <p v-for="error in shown.errors" :key="error">{{ error }}</p>
  </section>
</template>

<style scoped>
p {
  margin: 0;
}

.notice {
  color: var(--f1-warning);
}

.errors {
  background: color-mix(in srgb, var(--f1-bad) 14%, transparent);
  border-radius: 0.5rem;
  color: var(--f1-bad);
  padding: 0.5rem 0.8rem;
}
</style>

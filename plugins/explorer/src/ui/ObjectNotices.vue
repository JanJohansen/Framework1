<script setup lang="ts">
/** What matters more than the values of the selected object: that it is offline, that it may not be used, and the errors that it reports. */
import { ProblemText } from "@f1/sdk/vue";
import { useShownObject } from "./use-shown-object.ts";

const shown = useShownObject();
</script>

<template>
  <ProblemText v-if="!shown.object.online" title="Offline">These are the last known values, and it cannot be controlled.</ProblemText>
  <p v-if="shown.whyNotUsed" class="read-only">{{ shown.whyNotUsed }}.</p>
  <section v-if="shown.errors.length > 0" aria-label="Errors"><ProblemText :text="shown.errors" /></section>
</template>

<style scoped>
.read-only {
  color: var(--f1-quiet);
  margin: 0;
}
</style>

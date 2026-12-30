<script setup lang="ts">
/** What matters more than the values of the selected object: that it is offline, and the errors that it reports. */
import { ProblemText } from "@f1/sdk/vue";
import { useShownObject } from "./use-shown-object.ts";

const shown = useShownObject();
</script>

<template>
  <ProblemText v-if="!shown.object.online" title="It does not answer">What is seen here is how it was before, and it cannot be controlled.</ProblemText>
  <section v-if="shown.errors.length > 0" aria-label="Errors"><ProblemText :text="shown.errors" /></section>
</template>

<script setup lang="ts">
/** The logo that the app has made. If it fails, its content is shown instead, and the rest of the frame goes on. */
import { onErrorCaptured, ref, type Component } from "vue";

defineProps<{ logo: Component; isNarrow: boolean }>();
const hasFailed = ref(false);
onErrorCaptured((error) => {
  console.error("The logo of the app:", error);
  hasFailed.value = true;
  return false;
});
</script>

<template>
  <strong v-if="hasFailed"><slot /></strong>
  <component :is="logo" v-else :is-narrow="isNarrow" />
</template>

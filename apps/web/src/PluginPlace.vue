<script setup lang="ts">
/**
 * The place on the page of something from a plugin, given as its content. If it fails, the place says so, and the rest
 * of the page goes on. What Vue could still draw stays below the text, since a click that fails does not have to spoil the rest.
 */
import { computed, onErrorCaptured, shallowRef } from "vue";

const { title, problem } = defineProps<{
  /** What people call the plugin. */
  title: string;
  /** What is already known to be wrong. */
  problem?: string;
}>();

const thrown = shallowRef<string>();
const text = computed(() => problem ?? thrown.value);

onErrorCaptured((error) => {
  thrown.value = error instanceof Error ? error.message : String(error);
  // For whoever makes the plugin, with where it happened.
  console.error(`${title}:`, error);
  return false;
});
</script>

<template>
  <div v-if="text !== undefined" class="failed" role="alert">
    <strong>{{ title }} does not work as it should</strong>
    <p>{{ text }}</p>
  </div>
  <slot />
</template>

<style scoped>
.failed {
  border: 1px solid light-dark(#b00020, #ff8a80);
  border-radius: 0.5rem;
  margin: 1rem 0;
  padding: 0.5rem 1rem;
}

p {
  margin: 0.25rem 0 0;
  overflow-wrap: anywhere;
}
</style>

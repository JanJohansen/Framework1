<script setup lang="ts">
/** A command, or the change of a file with what is added and removed in colour. */
import { computed } from "vue";

const { text } = defineProps<{ text: string }>();
const lines = computed(() => text.split("\n").map((line) => ({ line, look: /^\+( |$)/.test(line) ? "added" : /^-( |$)/.test(line) ? "removed" : undefined })));
</script>

<template>
  <pre><span v-for="({ line, look }, index) in lines" :key="index" :class="look">{{ line }}{{ "\n" }}</span></pre>
</template>

<style scoped>
pre { background: var(--f1-field); border: 1px solid var(--f1-line); border-radius: var(--f1-radius); font-size: 0.8rem; margin: 0; max-height: 24rem; overflow: auto; overflow-wrap: anywhere; padding: 0.5rem 0.7rem; white-space: pre-wrap; }
.added { background: color-mix(in srgb, var(--f1-good) 16%, transparent); }
.removed { background: color-mix(in srgb, var(--f1-bad) 16%, transparent); }
</style>

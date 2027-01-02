<script setup lang="ts">
/** A command, or the change of a file with what is added and removed in colour. */
import { computed } from "vue";

/** `isGit` is for a difference as Git shows it, which has no space after the sign. */
const { text, isGit = false } = defineProps<{ text: string; isGit?: boolean }>();
const signs = computed(() => (isGit ? { added: /^\+(?!\+\+ )/, removed: /^-(?!-- )/ } : { added: /^\+( |$)/, removed: /^-( |$)/ }));
const lines = computed(() => text.split("\n").map((line) => ({ line, look: signs.value.added.test(line) ? "added" : signs.value.removed.test(line) ? "removed" : undefined })));
</script>

<template>
  <pre><span v-for="({ line, look }, index) in lines" :key="index" :class="look">{{ line }}{{ "\n" }}</span></pre>
</template>

<style scoped>
pre { background: var(--f1-surface); border: 1px solid var(--f1-line); border-radius: var(--f1-radius); font-size: var(--f1-text-small); margin: 0; max-height: 24rem; overflow: auto; overflow-wrap: anywhere; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3); white-space: pre-wrap; }
.added { background: color-mix(in srgb, var(--f1-good) 16%, transparent); }
.removed { background: color-mix(in srgb, var(--f1-bad) 16%, transparent); }
</style>

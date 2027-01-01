<script setup lang="ts">
/** Asks before a plugin is removed, and whether what it has saved goes too. */
import { ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import AskFirst from "./AskFirst.vue";
import type { ShownPlugin } from "./clients.ts";

const { plugin } = defineProps<{ plugin: ShownPlugin }>();
const emit = defineEmits<{ close: [] }>();
const f1 = useF1();
const forgetsSaved = ref(false);
</script>

<template>
  <AskFirst :title="`Remove ${plugin.title}?`" action="Remove" doing="Removing" is-danger :carry-out="() => f1.call(`${plugin.id}:calls.remove`, { forgetsSaved })" @close="emit('close')">
    <p v-if="plugin.instanceOf">It stops, and the other instances of {{ plugin.instanceOf }} go on.</p>
    <p v-else>It stops, and its UI goes away. {{ plugin.health === "missing" ? "Its folder is gone, so it can be added again only when the folder is back." : "Its folder stays, so it can be added again." }}</p>
    <label><input v-model="forgetsSaved" type="checkbox" /> Delete also what it has saved</label>
    <p class="quiet" :class="{ warning: forgetsSaved }">{{ forgetsSaved ? "Its configuration, its history and everything else that it has saved are deleted. This cannot be undone." : `What it has saved is kept, and is there if it is added again${plugin.instanceOf ? ` with the ID ${plugin.name}` : ""}.` }}</p>
  </AskFirst>
</template>

<style scoped>
label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2.5);
  margin-top: calc(var(--f1-step) * 4);
}

.quiet {
  color: var(--f1-quiet);
}

.warning {
  color: var(--f1-warning);
}
</style>

<script setup lang="ts">
/** Asks what another instance of a plugin is to be called, by people and in its IDs. */
import { computed, ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import AskFirst from "./AskFirst.vue";
import { idFrom, longestName, type ShownPlugin } from "./clients.ts";

const { plugin } = defineProps<{ plugin: ShownPlugin }>();
const emit = defineEmits<{ close: [] }>();
const f1 = useF1();
const title = ref("");
/** Follows the title until somebody writes another one. */
const chosenId = ref<string>();
const id = computed({ get: () => chosenId.value ?? idFrom(plugin.name, title.value), set: (value) => (chosenId.value = value || undefined) });
</script>

<template>
  <AskFirst :title="`Add another ${plugin.title}`" action="Add" doing="Adding" :carry-out="() => f1.call(`${plugin.id}:calls.addInstance`, { name: id, title })" @close="emit('close')">
    <p>It runs beside the first one, with a configuration of its own, such as for another address.</p>
    <label>Name <input v-model="title" required autocomplete="off" :maxlength="longestName" /></label>
    <label>ID <input v-model="id" required autocomplete="off" :maxlength="longestName" spellcheck="false" /></label>
    <p class="quiet">The IDs of its objects begin with <code>{{ id }}/</code>. This cannot be changed later.</p>
  </AskFirst>
</template>

<style scoped>
label {
  display: block;
  margin-top: calc(var(--f1-step) * 4);
}

input {
  box-sizing: border-box;
  display: block;
  margin-top: var(--f1-step);
  width: 100%;
}

.quiet {
  color: var(--f1-quiet);
}
</style>

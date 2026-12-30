<script setup lang="ts">
/** How a program is connected to F1: one chooses the program, and gets what to paste and where. Without a key, the text says where it belongs. */
import { computed, ref } from "vue";
import { isOnlyHere, programs } from "./connecting.ts";
import CopyText from "./CopyText.vue";

const { address, agentKey } = defineProps<{ address: string; agentKey?: string }>();

const chosen = ref(programs[0]!.id);
const program = computed(() => programs.find(({ id }) => id === chosen.value) ?? programs[0]!);
const text = computed(() => program.value.textFor(address, agentKey));
const { hostname } = location;
</script>

<template>
  <div>
    <label>Program <select v-model="chosen"><option v-for="{ id, name } in programs" :key="id" :value="id">{{ name }}</option></select></label>
    <ol>
      <li v-for="step in program.steps" :key="step">{{ step }}</li>
    </ol>
    <CopyText label="What to paste" :text="text" :rows="text.split('\n').length + 1" />
    <p v-if="program.note" class="quiet-text">{{ program.note }}</p>
    <p v-if="program.documentation"><a :href="program.documentation" target="_blank" rel="noreferrer">Documentation</a></p>
    <p v-if="isOnlyHere(hostname)" class="notice">The address works only on this computer. For a program on another one, write the IP address of this computer instead of {{ hostname }}.</p>
  </div>
</template>

<style scoped>
label {
  display: grid;
  gap: calc(var(--f1-step) * 1.5);
}

ol {
  margin: calc(var(--f1-step) * 3) 0;
  padding-left: calc(var(--f1-step) * 6);
}

li,
p {
  overflow-wrap: anywhere;
}

li + li {
  margin-top: var(--f1-step);
}

p {
  margin: calc(var(--f1-step) * 3) 0 0;
}

.quiet-text {
  color: var(--f1-quiet);
}

.notice {
  color: var(--f1-warning);
}
</style>

<script setup lang="ts">
/** The outputs of an object, each of which can be added as a card of its own. */
import { computed } from "vue";
import { useObject } from "./use-object.ts";

const { object } = defineProps<{ object: string }>();
const emit = defineEmits<{ add: [output: string] }>();
const { ports, isLoaded } = useObject(object);
const outputs = computed(() => ports.value.filter(({ output }) => output !== undefined));
</script>

<template>
  <p v-if="isLoaded && outputs.length === 0">It has no values.</p>
  <ul v-else aria-label="Values">
    <li v-for="{ name, label, description } in outputs" :key="name">
      <button type="button" class="quiet" :title="description" @click="emit('add', name)">{{ label }}</button>
    </li>
  </ul>
</template>

<style scoped>
ul {
  border-left: 1px solid var(--f1-line);
  list-style: none;
  margin: 0 0 calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 3);
  padding: 0;
}

button {
  color: var(--f1-quiet);
  overflow-wrap: anywhere;
  text-align: left;
  width: 100%;
}

p {
  color: var(--f1-quiet);
  margin: 0 0 calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 3);
}
</style>

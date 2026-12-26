<script setup lang="ts">
/** One of several values, in the list of the browser. Until one is chosen, it says so. `ValueControl` uses it for values that are not text too, so the list has their places. */
import { computed } from "vue";

const { id, label, choices, modelValue, disabled = false } = defineProps<{
  id?: string;
  label: string;
  choices: readonly { value: any; name?: string }[];
  modelValue?: any;
  disabled?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: any] }>();

const chosen = computed(() => choices.findIndex(({ value }) => value === modelValue));
</script>

<template>
  <select :id="id" data-frame :disabled="disabled" :aria-label="label" :value="chosen" @change="emit('update:modelValue', choices[Number(($event.target as HTMLSelectElement).value)]!.value)">
    <option value="-1" disabled>choose</option>
    <option v-for="({ value, name }, index) in choices" :key="index" :value="index">{{ name ?? value }}</option>
  </select>
</template>

<style scoped>
/* One with long texts does not take the room of its name. */
select {
  max-width: 15rem;
  min-width: min(9rem, 100%);
  width: 100%;
}
</style>

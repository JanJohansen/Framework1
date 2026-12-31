<script setup lang="ts">
/** The control for the ID of an audio file: a list with the names. It is used wherever one is chosen, such as beside a flow. */
import { computed } from "vue";
import { fileNames, noFile } from "./file-names.ts";

const { modelValue } = defineProps<{ id?: string; label: string; modelValue?: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
/** One that has been removed is still what is chosen, until another is. */
const isGone = computed(() => Boolean(modelValue) && !fileNames.value.has(modelValue!));
</script>

<template>
  <select :id="id" :value="modelValue ?? ''" :aria-label="label" :disabled="disabled" @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
    <option value="">{{ noFile }}</option>
    <option v-if="isGone" :value="modelValue">One that is gone</option>
    <option v-for="[each, name] in fileNames" :key="each" :value="each">{{ name }}</option>
  </select>
</template>

<script setup lang="ts">
/** The control for the ID of a text to speech: a list with the names. It is used wherever one is chosen, such as in the settings of the plugin. */
import { computed } from "vue";
import { noTextToSpeech, textToSpeechNames } from "./voice-names.ts";

const { modelValue } = defineProps<{ id?: string; label: string; modelValue?: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
/** One that has been removed is still what is chosen, until another is. */
const isGone = computed(() => Boolean(modelValue) && !textToSpeechNames.value.has(modelValue!));
</script>

<template>
  <select :id="id" :value="modelValue ?? ''" :aria-label="label" :disabled="disabled" @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
    <option value="">{{ noTextToSpeech }}</option>
    <option v-if="isGone" :value="modelValue">One that is gone</option>
    <option v-for="[each, name] in textToSpeechNames" :key="each" :value="each">{{ name }}</option>
  </select>
</template>

<script setup lang="ts">
/** The control for the ID of a voice: a list with the names. It is used wherever a voice is set, also by plugins that know nothing about speech. */
import { computed } from "vue";
import { ownVoice, voiceNames } from "./voice-names.ts";

const { modelValue } = defineProps<{ id?: string; label: string; modelValue?: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
/** One that has been removed is still what is chosen, until another is. */
const isGone = computed(() => Boolean(modelValue) && !voiceNames.value.has(modelValue!));
</script>

<template>
  <select :id="id" :value="modelValue ?? ''" :aria-label="label" :disabled="disabled" @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
    <option value="">{{ ownVoice }}</option>
    <option v-if="isGone" :value="modelValue">A voice that is gone</option>
    <option v-for="[voice, name] in voiceNames" :key="voice" :value="voice">{{ name }}</option>
  </select>
</template>

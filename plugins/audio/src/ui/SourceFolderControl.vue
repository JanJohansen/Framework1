<script setup lang="ts">
/** The control for the folder that a player plays: all files, Sounds, Music, or one of the folders in Music. */
import { computed } from "vue";
import { folderText } from "./source-text.ts";
import { useSources } from "./use-sources.ts";

const { modelValue = "" } = defineProps<{ id?: string; label: string; modelValue?: string; disabled?: boolean; valueType?: unknown }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const { folders, isLoaded } = useSources();
/** One without files is still what is chosen, until another is. */
const isGone = computed(() => modelValue !== "" && !folders.value.includes(modelValue));
</script>

<template>
  <select :id="id" :aria-label="label" :value="modelValue" :disabled="disabled" @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
    <option value="">{{ folderText("") }}</option>
    <option v-if="isGone" :value="modelValue">{{ folderText(modelValue) }}{{ isLoaded ? ", which has no files" : "" }}</option>
    <option v-for="folder in folders" :key="folder" :value="folder">{{ folderText(folder) }}</option>
  </select>
</template>

<style scoped>
select {
  max-width: 100%;
  min-width: 0;
}
</style>

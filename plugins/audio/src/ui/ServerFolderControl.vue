<script setup lang="ts">
/** The control for a folder on the computer that F1 runs on, such as the music folder: its path, and a button that opens the folder picker. */
import { ref } from "vue";
import FolderPicker from "./FolderPicker.vue";

const { modelValue = "" } = defineProps<{ id?: string; label: string; modelValue?: string; disabled?: boolean; valueType?: unknown }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const isChoosing = ref(false);
</script>

<template>
  <span class="folder">
    <span class="path" :class="{ none: modelValue === '' }">{{ modelValue || "Not chosen" }}</span>
    <button :id="id" type="button" :aria-label="`Choose ${label}`" :disabled="disabled" @click="isChoosing = true">Choose …</button>
    <FolderPicker v-if="isChoosing" :label="label" :start="modelValue" @choose="(path) => emit('update:modelValue', path)" @close="isChoosing = false" />
  </span>
</template>

<style scoped>
.folder {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
  justify-content: flex-end;
  min-width: 0;
}

.path {
  min-width: 0;
  overflow-wrap: anywhere;
}

.none {
  color: var(--f1-quiet);
}
</style>

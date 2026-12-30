<script setup lang="ts">
/** The browser's own slider, which says how far it is so that the track can be filled. */
const { min = 0, max = 100 } = defineProps<{ label: string; min?: number; max?: number; disabled?: boolean }>();
const value = defineModel<number>({ required: true });
</script>
<template><input v-model.number="value" type="range" :min="min" :max="max" :aria-label="label" :disabled="disabled" :style="{ '--part': `${((value - min) / (max - min)) * 100}%` }" /></template>

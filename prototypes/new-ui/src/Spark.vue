<script setup lang="ts">
const { values } = defineProps<{ values: number[] }>();
const [low, high] = [Math.min(...values), Math.max(...values)];
const line = values.map((value, index) => `${index ? "L" : "M"}${(index / (values.length - 1)) * 100} ${23 - ((value - low) / (high - low || 1)) * 22}`).join("");
</script>
<template><svg viewBox="0 0 100 24" preserveAspectRatio="none" style="display: block; height: 1.25rem; width: 100%" aria-hidden="true"><path :d="line" fill="none" stroke="var(--graph)" stroke-width="1.500" stroke-linejoin="round" vector-effect="non-scaling-stroke" /></svg></template>

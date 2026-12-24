<script setup lang="ts">
/** A small line of the latest values, with the lowest and the highest. */
import { computed } from "vue";
const props = defineProps<{ values: number[]; unit?: string }>();
const low = computed(() => Math.min(...props.values));
const high = computed(() => Math.max(...props.values));
const points = computed(() => props.values.map((value, index) => `${(index / (props.values.length - 1)) * 300},${44 - ((value - low.value) / (high.value - low.value || 1)) * 40}`).join(" "));
</script>
<template>
  <figure class="line"><svg viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true"><polyline :points="points" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke" /></svg><figcaption><span>highest {{ high }} {{ unit }}</span><span>lowest {{ low }} {{ unit }}</span></figcaption></figure>
</template>

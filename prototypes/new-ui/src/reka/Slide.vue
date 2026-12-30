<script setup lang="ts">
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from "reka-ui";
/** `large` is a slider that is as high as a button, and is filled. */
defineProps<{ label: string; min?: number; max?: number; disabled?: boolean; large?: boolean }>();
const value = defineModel<number>({ required: true });
</script>
<template>
  <SliderRoot class="slide" :class="{ large }" :model-value="[value]" :min="min" :max="max" :disabled="disabled" @update:model-value="(now) => now && (value = now[0]!)">
    <SliderTrack class="track"><SliderRange class="range" /></SliderTrack><SliderThumb class="thumb" :aria-label="label" />
  </SliderRoot>
</template>
<style scoped>
.slide { align-items: center; cursor: pointer; display: flex; height: 1.5rem; position: relative; touch-action: none; user-select: none; width: 100%; }
.track { background: var(--edge); border-radius: 1rem; flex: 1; height: 0.3125rem; overflow: hidden; position: relative; }
.range { background: var(--fill, var(--accent)); height: 100%; position: absolute; }
.thumb { background: #fff; border-radius: 50%; box-shadow: 0 1px 5px #000a; display: block; height: 1.125rem; width: 1.125rem; }
.large { height: 2.25rem; }
.large .track { background: color-mix(in srgb, var(--fill) 16%, #0003); border-radius: var(--radius); height: 100%; }
.large .range { opacity: 0.85; }
.large .thumb { background: #fffc; border-radius: 1rem; box-shadow: none; height: 1.125rem; translate: -0.375rem; width: 0.25rem; }
.slide[data-disabled] { cursor: default; opacity: 0.4; }
</style>

<script setup lang="ts">
import { ref, watch } from "vue";
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from "reka-ui";
const props = defineProps<{ modelValue: number; min: number; max: number; step?: number; unit?: string; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: number] }>();
const shown = ref([props.modelValue]);
const moving = ref(false);
watch(() => props.modelValue, (value) => (shown.value = [value]));
</script>
<template>
  <span class="range">
    <SliderRoot v-model="shown" class="slider" :min="min" :max="max" :step="step ?? 1" :disabled="disabled" @pointerdown="moving = true" @pointerup="moving = false" @value-commit="(value) => emit('update:modelValue', value[0]!)">
      <SliderTrack class="slider-track"><SliderRange class="slider-range" /></SliderTrack>
      <SliderThumb class="slider-thumb" :aria-label="label"><span v-if="moving" class="bubble">{{ shown[0] }} {{ unit }}</span></SliderThumb>
    </SliderRoot>
    <output>{{ shown[0] }}<small>{{ unit }}</small></output>
  </span>
</template>

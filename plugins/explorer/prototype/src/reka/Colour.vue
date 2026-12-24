<script setup lang="ts">
import { ref, watch } from "vue";
import { ColorAreaArea, ColorAreaRoot, ColorAreaThumb, ColorSliderRoot, ColorSliderThumb, ColorSliderTrack, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
const props = defineProps<{ modelValue: string; label: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const draft = ref(props.modelValue);
watch(() => props.modelValue, (value) => (draft.value = value));
const presets = ["#ffaa5a", "#ffe0b8", "#ffffff", "#ff4d4d", "#ff8ad1", "#a07bff", "#4d8dff", "#4fd6c4", "#7ed957"];
const choose = (value: string) => emit("update:modelValue", (draft.value = value));
</script>
<template>
  <PopoverRoot>
    <PopoverTrigger class="colour" :aria-label="label" :disabled="disabled"><span class="swatch" :style="{ background: modelValue }" />{{ modelValue }}</PopoverTrigger>
    <PopoverPortal>
      <PopoverContent class="menu floating picker" :side-offset="4" align="end">
        <ColorAreaRoot v-slot="{ style }" v-model="draft" color-space="hsb" x-channel="saturation" y-channel="brightness" class="area" @change-end="emit('update:modelValue', draft)">
          <ColorAreaArea class="area-field" :style="style"><ColorAreaThumb class="area-thumb" /></ColorAreaArea>
        </ColorAreaRoot>
        <ColorSliderRoot v-model="draft" color-space="hsb" channel="hue" class="slider" @change-end="emit('update:modelValue', draft)">
          <ColorSliderTrack class="hue" /><ColorSliderThumb class="slider-thumb" aria-label="Hue" />
        </ColorSliderRoot>
        <div class="presets"><button v-for="preset in presets" :key="preset" type="button" class="swatch" :style="{ background: preset }" :aria-label="preset" @click="choose(preset)" /></div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

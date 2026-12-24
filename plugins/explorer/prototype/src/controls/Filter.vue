<script setup lang="ts">
import { onScopeDispose, ref } from "vue";
const props = defineProps<{ modelValue: string[]; options: { value: string; count: number }[]; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string[]] }>();
const menu = ref<HTMLDetailsElement>();
/** A click outside closes the menu, and so does Escape. */
const close = (event: Event) => {
  if (menu.value?.open && (event instanceof KeyboardEvent ? event.key === "Escape" : !menu.value.contains(event.target as Node))) menu.value.open = false;
};
document.addEventListener("pointerdown", close);
document.addEventListener("keydown", close);
onScopeDispose(() => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); });
const toggle = (value: string) => emit("update:modelValue", props.modelValue.includes(value) ? props.modelValue.filter((other) => other !== value) : [...props.modelValue, value]);
</script>
<template>
  <details ref="menu" class="filter">
    <summary :class="{ active: modelValue.length }">{{ label }}<span v-if="modelValue.length" class="count">{{ modelValue.length }}</span></summary>
    <div class="menu">
      <label v-for="option in options" :key="option.value"><input type="checkbox" :checked="modelValue.includes(option.value)" @change="toggle(option.value)" /><span>{{ option.value }}</span><small>{{ option.count }}</small></label>
    </div>
  </details>
</template>

<script setup lang="ts">
/** The switch of the shop, which F1 shows wherever something is turned on or off: a label with ON and OFF, of which one is printed. Without a value, neither is. */
const { id, label, modelValue = undefined, disabled = false } = defineProps<{ id?: string; label: string; modelValue?: boolean; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();
</script>

<template>
  <button :id="id" type="button" role="switch" class="press" :aria-checked="modelValue === true" :aria-label="label" :disabled="disabled" @click="emit('update:modelValue', !modelValue)">
    <span :class="{ printed: modelValue === true }">ON</span><span :class="{ printed: modelValue === false }">OFF</span>
  </button>
</template>

<style scoped>
.press {
  display: inline-flex;
  font-size: var(--f1-text-small);
  font-weight: 700;
  gap: 0;
  padding: calc(var(--f1-step) * 0.5);
}

span {
  align-content: center;
  color: var(--f1-quiet);
  min-width: 2.1rem;
  text-align: center;
}

.printed {
  background: var(--f1-accent);
  color: var(--f1-on-accent);
}
</style>

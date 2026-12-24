<script setup lang="ts">
/**
 * An on-off switch for a yes-or-no value. It is a button that shows its state as `true` or `false`, so a screen reader and the keyboard
 * get the same as a mouse. Without a value it says so, instead of claiming that it is `false`. A click asks for the other value, and the parent decides what to do with it.
 */
const { id, label, modelValue, disabled = false } = defineProps<{ id?: string; label: string; modelValue: boolean | undefined; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();
</script>

<template>
  <button :id="id" type="button" role="switch" class="switch" :aria-checked="modelValue === true" :aria-label="label" :disabled="disabled" @click="emit('update:modelValue', !modelValue)">
    {{ modelValue ?? "not set yet" }}
  </button>
</template>

<style scoped>
.switch {
  background: var(--f1-raised);
  border: 1px solid var(--f1-quiet);
  border-radius: 999px;
  color: var(--f1-text);
  font-variant-numeric: tabular-nums;
  min-width: 4.5rem;
  padding: 0.2rem 0.9rem;
}

.switch:focus-visible {
  outline: 2px solid var(--f1-accent);
  outline-offset: 2px;
}

.switch[aria-checked="true"] {
  background: var(--f1-accent);
  border-color: var(--f1-accent);
  color: var(--f1-on-accent);
}

.switch:disabled {
  opacity: 0.5;
}
</style>

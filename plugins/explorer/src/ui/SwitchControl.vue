<script setup lang="ts">
/**
 * An on-off switch for a yes-or-no value. It is a button that says whether it is on, so a screen reader and the keyboard get the same
 * as a mouse. A click asks for the other value, and the parent decides what to do with it.
 */
const { id, label, modelValue, disabled = false } = defineProps<{ id?: string; label: string; modelValue: boolean; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();
</script>

<template>
  <button :id="id" type="button" role="switch" class="switch" :aria-checked="modelValue" :aria-label="label" :disabled="disabled" @click="emit('update:modelValue', !modelValue)">
    <span class="knob" aria-hidden="true" />
  </button>
</template>

<style scoped>
.switch {
  align-items: center;
  background: var(--f1-raised);
  border: 1px solid var(--f1-quiet);
  border-radius: 999px;
  display: inline-flex;
  flex: none;
  height: 1.6rem;
  padding: 0 0.15rem;
  position: relative;
  width: 2.8rem;
}

.switch:focus-visible {
  outline: 2px solid var(--f1-accent);
  outline-offset: 2px;
}

.switch[aria-checked="true"] {
  background: var(--f1-accent);
  border-color: var(--f1-accent);
}

.switch:disabled {
  opacity: 0.5;
}

.knob {
  background: var(--f1-text);
  border-radius: 50%;
  height: 1.1rem;
  transition: transform 0.15s;
  width: 1.1rem;
}

.switch[aria-checked="true"] .knob {
  background: var(--f1-on-accent);
  transform: translateX(1.2rem);
}
</style>

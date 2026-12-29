<script setup lang="ts">
/**
 * An on-off switch for a yes-or-no value. It is a button that shows its state as `true` or `false` to the left of its track, so that
 * switches above each other line up at the right. Without a value it says so, instead of claiming that it is `false`. A click asks for the
 * other value, and the parent decides what to do with it. Where the state is already said beside it, `--f1-switch-text: none` leaves it out.
 */
const { id, label, modelValue = undefined, disabled = false } = defineProps<{ id?: string; label: string; modelValue?: boolean; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();
</script>

<template>
  <button :id="id" data-frame type="button" role="switch" class="switch" :class="{ unset: modelValue === undefined }" :aria-checked="modelValue === true" :aria-label="label" :disabled="disabled" @click="emit('update:modelValue', !modelValue)">
    <span class="text">{{ modelValue ?? "not set yet" }}</span><span class="track"><span class="thumb" /></span>
  </button>
</template>

<style scoped>
.switch {
  align-items: center;
  background: none;
  border: none;
  display: inline-flex;
  font-variant-numeric: tabular-nums;
  gap: 0.6rem;
  justify-content: flex-end;
  min-width: var(--f1-control);
  padding: 0;
}

.switch:hover {
  background: none;
}

.switch:focus-visible {
  outline-offset: 2px;
}

.text {
  display: var(--f1-switch-text, inline);
}

.track {
  background: var(--f1-raised);
  border: 1px solid var(--f1-border);
  border-radius: 1rem;
  box-sizing: border-box;
  height: 1.4rem;
  padding: 0.15rem;
  width: 2.5rem;
}

.thumb {
  background: var(--f1-border);
  border-radius: 50%;
  display: block;
  height: 0.98rem;
  transition: translate 0.12s;
  width: 0.98rem;
}

[aria-checked="true"] .track {
  background: var(--f1-accent);
  border-color: var(--f1-accent);
}

[aria-checked="true"] .thumb {
  background: var(--f1-on-accent);
  translate: 1.1rem;
}

.unset {
  color: var(--f1-quiet);
}

/* Nobody knows whether it is on. */
.unset .thumb {
  translate: 0.55rem;
}

@media (prefers-reduced-motion: reduce) {
  .thumb {
    transition: none;
  }
}
</style>

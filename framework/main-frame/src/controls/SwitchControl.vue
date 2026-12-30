<script setup lang="ts">
/**
 * An on-off switch for a yes-or-no value. It is a button that shows its state as `true` or `false` to the left of its track, so that
 * switches above each other line up at the right. Without a value it says so, instead of claiming that it is `false`. A click asks for the
 * other value, and the parent decides what to do with it. Where the state is already said beside it, `--f1-switch-text: none` leaves it out. What is around it
 * can give it another colour than the accent with `--f1-control-fill`, such as that of a lamp.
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
/* In the same layer as the common look, so that a theme can change the shape with a rule that is more precise. */
@layer f1 {
  .switch {
    align-items: center;
    background: none;
    border: none;
    display: inline-flex;
    font-variant-numeric: tabular-nums;
    gap: calc(var(--f1-step) * 2.5);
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
    background: var(--f1-border);
    border-radius: 100vmax;
    box-sizing: border-box;
    height: 1.375rem;
    padding: 3px;
    width: 2.5rem;
  }

  .thumb {
    background: var(--f1-text);
    border-radius: 50%;
    display: block;
    height: 1rem;
    transition: translate 0.15s;
    width: 1rem;
  }

  [aria-checked="true"] .track {
    background: var(--f1-control-fill, var(--f1-accent));
  }

  [aria-checked="true"] .thumb {
    background: var(--f1-on-accent);
    translate: 1.125rem;
  }

  .unset {
    color: var(--f1-quiet);
  }

  /* Nobody knows whether it is on. */
  .unset .thumb {
    background: var(--f1-quiet);
    translate: 0.5625rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .thumb {
      transition: none;
    }
  }
}
</style>

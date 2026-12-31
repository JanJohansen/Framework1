<script setup lang="ts">
/** A field with what it is above it, and perhaps a help text below it. The field is in the slot, and gets an ID and a label from it. */
import { useId } from "vue";

defineProps<{ label: string; help?: string }>();
const id = useId();
</script>

<template>
  <div class="field">
    <label :for="id">{{ label }}</label>
    <slot :id="id" />
    <small v-if="help">{{ help }}</small>
  </div>
</template>

<style scoped>
.field {
  display: grid;
  gap: var(--f1-step);
  grid-template-columns: minmax(0, 1fr);
}

label,
small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}
</style>

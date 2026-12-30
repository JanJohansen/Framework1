<script setup lang="ts">
/**
 * A name with its description, which is shown when the mouse is on the name, when the name has the focus, and when it is tapped. The
 * tooltip of a browser comes only with a mouse, and late. Without a description it is only the name.
 */
import { useId } from "vue";

defineProps<{ name: string; description?: string }>();
const id = useId();
</script>

<template>
  <span v-if="description" class="name described" tabindex="0" :aria-describedby="id">{{ name }}</span>
  <span v-else class="name">{{ name }}</span>
  <span v-if="description" :id="id" role="tooltip" class="description">{{ description }}</span>
</template>

<style scoped>
.name {
  overflow-wrap: anywhere;
}

.described {
  border-radius: calc(var(--f1-radius) / 2);
  cursor: help;
}

/* It is over what is below, so that nothing moves. It is placed in what is around the name, which must have a `position`. */
.description {
  background: var(--f1-text);
  border-radius: var(--f1-radius);
  color: var(--f1-surface);
  display: none;
  font-size: var(--f1-text-small);
  font-weight: normal;
  left: 0;
  line-height: 1.35;
  max-width: min(17rem, 75vw);
  padding: var(--f1-step) calc(var(--f1-step) * 2.5);
  pointer-events: none;
  position: absolute;
  top: calc(100% + 0.3rem);
  width: max-content;
  z-index: 30;
}

.described:is(:hover, :focus) + .description {
  display: block;
}
</style>

<script setup lang="ts">
/** A small button with a menu of buttons, which closes when one of them is clicked. What is around it must have a `position`, since the menu opens at its right edge. */
import { useTemplateRef } from "vue";
import { useClosingMenu } from "@f1/sdk/vue";

const { label } = defineProps<{ /** What a screen reader reads. */ label: string }>();
const menu = useTemplateRef<HTMLDetailsElement>("menu");
useClosingMenu(menu);
</script>

<template>
  <details ref="menu" @dragstart.prevent.stop>
    <summary :aria-label="label" title="More"><span aria-hidden="true">⋯</span></summary>
    <!-- Before what the button does, since that can take the menu away. -->
    <div class="menu" @click.capture="menu!.open = false"><slot /></div>
  </details>
</template>

<style scoped>
details {
  flex: none;
}

summary {
  align-items: center;
  border-radius: var(--f1-radius);
  color: var(--f1-quiet);
  cursor: pointer;
  display: flex;
  height: var(--f1-control);
  justify-content: center;
  list-style: none;
  width: var(--f1-control);
}

summary::-webkit-details-marker {
  display: none;
}

summary:hover,
[open] > summary {
  background: var(--f1-raised);
  color: var(--f1-text);
}

.menu {
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-card-radius);
  box-shadow: var(--f1-shadow-menu);
  display: grid;
  min-width: 11rem;
  padding: var(--f1-step);
  position: absolute;
  right: 0;
  top: 100%;
  z-index: 2;
}

.menu :deep(button) {
  text-align: left;
}
</style>

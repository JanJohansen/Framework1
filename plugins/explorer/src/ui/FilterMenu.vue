<script setup lang="ts">
/**
 * One filter above the list of objects, such as the room: a small button that opens a menu with its values, each with how many objects it
 * would give. The button says how many values are chosen. The menu is as wide as what is around it, which must have a `position`.
 */
import { computed, useTemplateRef } from "vue";
import type { FilterGroup } from "./filters.ts";
import { useClosingMenu } from "./use-closing-menu.ts";

const { group } = defineProps<{ group: FilterGroup }>();
const emit = defineEmits<{ toggle: [value: string] }>();
const menu = useTemplateRef<HTMLDetailsElement>("menu");
useClosingMenu(menu);
const chosenCount = computed(() => group.values.filter(({ isChosen }) => isChosen).length);
</script>

<template>
  <details ref="menu" class="filter">
    <summary :class="{ active: chosenCount > 0 }">{{ group.title }}<span v-if="chosenCount > 0" class="chosen" :aria-label="`${chosenCount} chosen`">{{ chosenCount }}</span></summary>
    <div class="menu">
      <label v-for="value in group.values" :key="value.value" :title="value.hint">
        <input type="checkbox" :checked="value.isChosen" @change="emit('toggle', value.value)" />
        <span class="label">{{ value.label }}</span>
        <span class="count">{{ value.count }}</span>
      </label>
    </div>
  </details>
</template>

<style scoped>
summary {
  align-items: center;
  border: 1px solid var(--f1-line);
  border-radius: 2rem;
  box-sizing: border-box;
  color: var(--f1-quiet);
  cursor: pointer;
  display: flex;
  gap: 0.35rem;
  list-style: none;
  min-height: min(var(--f1-control), 2.75rem);
  padding: 0.15rem 0.7rem;
}

summary::-webkit-details-marker {
  display: none;
}

summary::after {
  content: "▾";
}

summary:hover {
  background: var(--f1-raised);
}

.active {
  background: var(--f1-selected);
  border-color: transparent;
  color: var(--f1-text);
}

.chosen {
  background: var(--f1-raised);
  border-radius: 2rem;
  font-size: 0.75rem;
  min-width: 1.3rem;
  text-align: center;
}

.menu {
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: 0.6rem;
  box-shadow: 0 0.6rem 1.6rem rgb(0 0 0 / 0.3);
  box-sizing: border-box;
  left: 0;
  max-height: min(24rem, 60vh);
  overflow: auto;
  padding: 0.35rem;
  position: absolute;
  right: 0;
  top: calc(100% + 0.3rem);
  z-index: 20;
}

label {
  align-items: center;
  border-radius: 0.35rem;
  cursor: pointer;
  display: grid;
  gap: 0.55rem;
  grid-template-columns: auto minmax(0, 1fr) auto;
  min-height: var(--f1-control);
  padding: 0 0.5rem;
}

label:hover {
  background: var(--f1-raised);
}

.label {
  overflow-wrap: anywhere;
}

.count {
  color: var(--f1-quiet);
  font-size: 0.8rem;
}
</style>

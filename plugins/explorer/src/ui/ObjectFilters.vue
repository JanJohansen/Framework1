<script setup lang="ts">
/**
 * The groups of the left panel: the owner, the type and the tags with few values. Each group is closed at first, and its summary says
 * how many values are chosen. Values in a group are alternatives, and each shows how many objects there would be with it. Choosing one
 * reports it, and the view decides what that means.
 */
import type { FilterGroup } from "./filters.ts";

defineProps<{ groups: readonly FilterGroup[] }>();
const emit = defineEmits<{ toggle: [key: string, value: string] }>();

/** How many values of a group are chosen, which the summary shows while the group is closed. */
function chosenCount(group: FilterGroup): number {
  return group.values.filter(({ isChosen }) => isChosen).length;
}
</script>

<template>
  <div class="groups">
    <details v-for="group in groups" :key="group.key" class="group">
      <summary>
        {{ group.title }}
        <span v-if="chosenCount(group) > 0" class="chosen">{{ chosenCount(group) }} chosen</span>
      </summary>
      <label v-for="value in group.values" :key="value.value" class="value">
        <input type="checkbox" :checked="value.isChosen" @change="emit('toggle', group.key, value.value)" />
        <span class="label">{{ value.label }}</span>
        <span class="count">{{ value.count }}</span>
      </label>
    </details>
  </div>
</template>

<style scoped>
.groups {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 0.6rem 0.75rem;
}

.group {
  min-width: 0;
}

.group summary {
  color: var(--f1-quiet);
  cursor: pointer;
  font-size: 0.75rem;
  text-transform: uppercase;
}

.chosen {
  margin-left: 0.4rem;
  text-transform: none;
}

.group .value {
  padding-top: 0.2rem;
}

.value {
  align-items: center;
  display: flex;
  gap: 0.4rem;
  min-height: 1.6rem;
}

.label {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.count {
  color: var(--f1-quiet);
  flex: none;
  font-size: 0.8rem;
}
</style>

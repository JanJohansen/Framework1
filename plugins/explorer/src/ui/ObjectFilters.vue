<script setup lang="ts">
/**
 * The groups of the left panel: the owner, the type and the tags with few values. Values in a group are alternatives, and each
 * shows how many objects there would be with it. Choosing one reports it, and the view decides what that means.
 */
import type { FilterGroup } from "./filters.ts";

defineProps<{ groups: readonly FilterGroup[] }>();
const emit = defineEmits<{ toggle: [key: string, value: string] }>();
</script>

<template>
  <div class="groups">
    <fieldset v-for="group in groups" :key="group.key">
      <legend>{{ group.title }}</legend>
      <label v-for="value in group.values" :key="value.value" class="value">
        <input type="checkbox" :checked="value.isChosen" @change="emit('toggle', group.key, value.value)" />
        <span class="label">{{ value.label }}</span>
        <span class="count">{{ value.count }}</span>
      </label>
    </fieldset>
  </div>
</template>

<style scoped>
.groups {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 0.6rem 0.75rem;
}

fieldset {
  border: none;
  margin: 0;
  min-width: 0;
  padding: 0;
}

legend {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  padding: 0;
  text-transform: uppercase;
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

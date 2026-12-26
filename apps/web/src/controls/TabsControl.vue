<script setup lang="ts">
/** Tabs with what is in the open one below them. The arrow keys go from tab to tab, and only the open one is reached with the Tab key, as everywhere. */
import { nextTick } from "vue";

const { tabs, modelValue } = defineProps<{ label: string; tabs: readonly { value: string; name: string }[]; modelValue?: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();

async function step(event: KeyboardEvent) {
  const distance = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (distance === undefined) return;
  event.stopPropagation();
  const place = tabs.findIndex(({ value }) => value === modelValue);
  const list = event.currentTarget as HTMLElement;
  emit("update:modelValue", tabs[(place + distance + tabs.length) % tabs.length]!.value);
  await nextTick();
  list.querySelector<HTMLElement>("[aria-selected=true]")?.focus();
}
</script>

<template>
  <div class="tabs" role="tablist" data-frame :aria-label="label" @keydown="step">
    <button v-for="{ value, name } in tabs" :key="value" type="button" role="tab" class="quiet" :aria-selected="value === modelValue" :tabindex="value === modelValue ? 0 : -1" @click="emit('update:modelValue', value)">{{ name }}</button>
  </div>
  <div v-if="$slots.default" class="open" role="tabpanel" :aria-label="tabs.find(({ value }) => value === modelValue)?.name"><slot /></div>
</template>

<style scoped>
.tabs {
  border-bottom: 1px solid var(--f1-border);
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.2rem;
}

button {
  border-radius: var(--f1-radius) var(--f1-radius) 0 0;
  box-shadow: none;
  color: var(--f1-quiet);
  min-width: var(--f1-control);
  padding: 0.2rem 0.7rem;
}

[aria-selected="true"] {
  box-shadow: inset 0 -3px var(--f1-accent);
  color: var(--f1-text);
  font-weight: 650;
}

/* Five of them have room beside each other on a phone. */
@media (max-width: 700px) {
  .tabs {
    column-gap: 0;
  }

  button {
    padding-inline: 0.5rem;
  }
}

.open {
  min-width: 0;
}
</style>

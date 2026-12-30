<script setup lang="ts">
/** Tabs with what is in the open one below them. The arrow keys go from tab to tab, and only the open one is reached with the Tab key, as everywhere. */
import { nextTick } from "vue";
import type { Tab } from "@f1/sdk/vue";
import LevelSign from "./LevelSign.vue";

const { tabs, modelValue } = defineProps<{ label: string; tabs: readonly Tab[]; modelValue?: string }>();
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
    <button v-for="{ value, name, hint, sign } in tabs" :key="value" type="button" role="tab" class="quiet" :title="hint" :aria-selected="value === modelValue" :tabindex="value === modelValue ? 0 : -1" @click="emit('update:modelValue', value)">{{ name }}<LevelSign v-if="sign" :level="sign" /></button>
  </div>
  <div v-if="$slots.default" class="open" role="tabpanel" :aria-label="tabs.find(({ value }) => value === modelValue)?.name"><slot /></div>
</template>

<style scoped>
/* In the same layer as the common look, so that a theme can change the shape with a rule that is more precise. */
@layer f1 {
  /* They lead somewhere, and must not look like buttons that do something. */
  .tabs {
    border-bottom: 1px solid var(--f1-line);
    display: flex;
    flex-wrap: wrap;
    gap: 0 calc(var(--f1-step) * 5);
  }

  button {
    border-radius: 0;
    color: var(--f1-quiet);
    min-width: var(--f1-control);
    padding: 0;
  }

  button.quiet:hover:enabled {
    background: none;
    color: var(--f1-text);
  }

  [aria-selected="true"] {
    box-shadow: inset 0 -2px var(--f1-accent);
    color: var(--f1-text);
    font-weight: 600;
  }

  /* Five of them have room beside each other on a phone. */
  @media (max-width: 700px) {
    .tabs {
      column-gap: calc(var(--f1-step) * 3);
    }
  }

  .open {
    min-width: 0;
  }
}
</style>

<script setup lang="ts">
/** What the main frame provides around the slots of `f1.navigation@1`: a link to the view of the plugin. */
import { computed, inject, watchEffect } from "vue";
import { TemplateSlot, usePage, useTemplateUser } from "@f1/sdk/vue";
import { frameKey } from "./places.ts";

const { title } = defineProps<{ title: string }>();
const { current, showsNames, navigationTitles } = inject(frameKey)!;
const { addressOf } = usePage();
const plugin = useTemplateUser();
const isCurrent = computed(() => current.value === plugin);
watchEffect(() => navigationTitles.set(plugin, title));
</script>

<template>
  <a data-frame :href="addressOf(plugin)" :class="{ current: isCurrent, compact: !showsNames }" :aria-current="isCurrent ? 'page' : undefined" :title="showsNames ? undefined : title">
    <TemplateSlot as="span" class="icon" :data-plugin="plugin" :content="$slots.icon">{{ title.slice(0, 1) }}</TemplateSlot>
    <span class="name">{{ title }}</span>
    <TemplateSlot v-if="$slots.badge" as="span" class="badge" :data-plugin="plugin" :content="$slots.badge" />
  </a>
</template>

<style scoped>
a {
  align-items: center;
  border-radius: var(--f1-radius);
  color: var(--f1-quiet);
  display: flex;
  flex: none;
  flex-direction: column;
  gap: calc(var(--f1-step) * 0.5);
  justify-content: center;
  min-height: 2.75rem;
  padding: calc(var(--f1-step) * 1.5) 0;
  position: relative;
  text-decoration: none;
}

a:hover {
  color: var(--f1-text);
}

.current {
  color: var(--f1-accent);
  font-weight: 600;
}

.icon {
  border-radius: 100vmax;
  display: flex;
  justify-content: center;
  line-height: 1.375rem;
  min-width: 1.375rem;
  padding: calc(var(--f1-step) * 0.5) calc(var(--f1-step) * 3.5);
}

.current .icon {
  background: color-mix(in srgb, var(--f1-accent) 26%, transparent);
}

.name {
  font-size: var(--f1-text-small);
  max-width: 100%;
  overflow-wrap: anywhere;
  text-align: center;
}

.badge {
  background: var(--f1-accent);
  border-radius: 100vmax;
  color: var(--f1-on-accent);
  font-size: var(--f1-text-small);
  font-weight: 600;
  left: calc(50% + 0.3rem);
  line-height: 1rem;
  min-width: 1rem;
  position: absolute;
  text-align: center;
  top: 0.2rem;
}

/* A sign has a colour and a shape of its own. */
.badge:has(svg) {
  background: none;
  font-size: var(--f1-text-normal);
  left: calc(50% + 0.5rem);
  top: 0;
}

/* On a narrow screen, there is always room for the names. */
@media (min-width: 701px) {
  .compact .icon {
    padding-inline: calc(var(--f1-step) * 2.5);
  }

  /* Out of sight, but a screen reader still reads it. */
  .compact .name {
    clip-path: inset(50%);
    height: 1px;
    overflow: hidden;
    position: absolute;
    white-space: nowrap;
    width: 1px;
  }
}

@media (max-width: 700px) {
  a {
    flex: 1;
    min-width: 2.75rem;
  }

  /* The longest names have room for a whole word, also when there are six. */
  .name {
    font-size: var(--f1-text-small);
    letter-spacing: -0.02em;
    max-width: none;
    white-space: nowrap;
  }
}
</style>

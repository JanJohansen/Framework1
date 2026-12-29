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
  border-radius: 0.5rem;
  color: var(--f1-quiet);
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  justify-content: center;
  min-height: 2.75rem;
  padding: 0.35rem 0;
  position: relative;
  text-decoration: none;
}

a:hover {
  color: var(--f1-text);
}

.current {
  color: var(--f1-accent);
}

.icon {
  border-radius: 1rem;
  display: flex;
  justify-content: center;
  line-height: 1.375rem;
  min-width: 1.375rem;
  padding: 0.15rem 0.9rem;
}

.current .icon {
  background: var(--f1-selected);
}

.name {
  font-size: 0.7rem;
  max-width: 100%;
  overflow-wrap: anywhere;
  text-align: center;
}

.badge {
  background: var(--f1-accent);
  border-radius: 1rem;
  color: var(--f1-on-accent);
  font-size: 0.65rem;
  font-weight: 600;
  left: calc(50% + 0.3rem);
  line-height: 1rem;
  min-width: 1rem;
  position: absolute;
  text-align: center;
  top: 0.2rem;
}

/* On a narrow screen, there is always room for the names. */
@media (min-width: 701px) {
  .compact .icon {
    padding-inline: 0.6rem;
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
    font-size: 0.65rem;
    letter-spacing: -0.02em;
    max-width: none;
    white-space: nowrap;
  }
}
</style>

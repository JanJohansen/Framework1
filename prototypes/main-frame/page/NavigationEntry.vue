<script setup lang="ts">
defineProps<{ plugin: string; title: string; current: boolean; labelled: boolean }>();
</script>

<template>
  <a :href="`#/${plugin}`" :class="{ current, labelled }" :aria-current="current ? 'page' : undefined" :title="labelled ? undefined : title" :data-plugin="plugin">
    <span class="icon"><slot name="icon">{{ title[0] }}</slot></span>
    <span class="label">{{ title }}</span>
    <span v-if="$slots.badge" class="badge"><slot name="badge" /></span>
  </a>
</template>

<style scoped>
a { align-items: center; border-radius: 0.5rem; color: var(--f1-quiet); display: flex; flex-direction: column; gap: 0.15rem; justify-content: center; min-height: 2.75rem; position: relative; text-decoration: none; }
a:hover { color: var(--f1-text); }
.current { color: var(--f1-accent); }
.current:not(.labelled) { border-radius: 0; box-shadow: inset 2px 0 var(--f1-accent); }
.labelled { padding: 0.35rem 0; }
.labelled .icon { border-radius: 1rem; display: flex; padding: 0.15rem 0.9rem; }
.labelled.current .icon { background: var(--f1-selected); }
.label { font-size: 0.7rem; }
a:not(.labelled) .label { clip-path: inset(50%); height: 1px; overflow: hidden; position: absolute; white-space: nowrap; width: 1px; }
.icon :slotted(svg) { display: block; }
.badge { background: var(--f1-accent); border-radius: 1rem; color: var(--f1-on-accent); font-size: 0.65rem; font-weight: 600; left: calc(50% + 0.3rem); line-height: 1rem; min-width: 1rem; position: absolute; text-align: center; top: 0.2rem; }
@media (max-width: 700px) { .current:not(.labelled) { box-shadow: inset 0 2px var(--f1-accent); } a { flex: 1; } }
</style>

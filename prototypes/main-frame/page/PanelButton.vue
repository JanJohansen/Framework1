<script setup lang="ts">
const { side } = defineProps<{ side: "left" | "right" }>();
const open = defineModel<boolean>({ required: true });
</script>

<template>
  <button class="quiet panel-button" :aria-pressed="open" :aria-label="`${open ? 'Hide' : 'Show'} the ${side} panel`" :title="`${open ? 'Hide' : 'Show'} the ${side} panel`" @click="open = !open">
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5" /><rect :x="side === 'left' ? 1.5 : 10" y="2.5" width="4.5" height="11" :fill="open ? 'currentColor' : 'none'" /></svg>
  </button>
</template>

<style scoped>
.panel-button { align-items: center; color: var(--f1-quiet); display: inline-flex; padding: 0.2rem 0.4rem; }
</style>

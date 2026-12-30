<script setup lang="ts">
/** How serious something is, on the corner of an icon. The shape says it too, for those who do not see the colours. */
defineProps<{ level: "warning" | "alarm" }>();
</script>
<template>
  <svg viewBox="0 0 24 24" class="level" :class="level" aria-hidden="true">
    <path v-if="level === 'alarm'" d="M12 2.500 23 21.500H1z" /><circle v-else cx="12" cy="12" r="10" />
    <path class="mark" :d="level === 'alarm' ? 'M12 9.500v5.500M12 18.200h.01' : 'M12 6.500v6.500M12 17.200h.01'" />
  </svg>
</template>
<style scoped>
.level { fill: var(--warning); height: 1.125rem; overflow: visible; paint-order: stroke; stroke: var(--frame); stroke-linejoin: round; stroke-width: 3; width: 1.125rem; }
.alarm { fill: var(--bad); height: 1.25rem; width: 1.25rem; }
.mark { fill: none; stroke: #16181d; stroke-linecap: round; stroke-width: 2.8; }
</style>

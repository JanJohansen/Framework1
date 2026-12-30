<script setup lang="ts">
/** The logo of the shop, or its first letter where there is little room. */
defineProps<{ isNarrow: boolean }>();
</script>

<template>
  <strong class="logo" title="The Print Shop">{{ isNarrow ? "P" : "PRINT" }}</strong>
</template>

<style scoped>
.logo {
  border: 2px solid var(--f1-accent);
  color: var(--f1-accent);
  letter-spacing: 0.08em;
  padding: 0 calc(var(--f1-step) * 1.5);
}
</style>

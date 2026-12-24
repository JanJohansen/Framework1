<script setup lang="ts">
/** A row that is not a port, with anything at its right edge. It is `Row` for the plugins. */
import PortRow from "../PortRow.vue";

defineProps<{ name: string; description?: string; dimmed?: boolean }>();
</script>

<template>
  <PortRow :name="name" :description="description" :dimmed="dimmed">
    <slot />
    <template v-if="$slots.below" #below><slot name="below" /></template>
  </PortRow>
</template>

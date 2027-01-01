<script setup lang="ts">
/** Tells that another model was used than the one that was chosen, and why. Shows nothing when it was the chosen one. */
import { describedModel } from "../types/catalog.ts";
import type { UsedModel } from "../types/index.ts";

defineProps<{ used?: Partial<UsedModel> }>();
</script>

<template>
  <small v-if="used?.model && used.fallbackReason" class="fallback" role="status">{{ describedModel(used.model)?.title ?? used.model }} was used instead. {{ used.fallbackReason }}.</small>
</template>

<style scoped>
.fallback {
  color: var(--f1-warning);
}
</style>

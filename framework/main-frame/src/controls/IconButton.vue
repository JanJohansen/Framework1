<script setup lang="ts">
/** What the page provides for `IconButton` of the SDK. */
import type { IconName } from "@f1/sdk/vue";
import Icon from "./Icon.vue";

defineProps<{ icon: IconName; label: string; title?: string; isDanger?: boolean }>();
</script>

<template>
  <button type="button" data-frame class="quiet only-icon" :class="{ removes: isDanger }" :aria-label="label" :title="title ?? label"><Icon :name="icon" /></button>
</template>

<style scoped>
.only-icon {
  color: var(--f1-quiet);
  flex: none;
  min-width: var(--f1-control);
  padding: 0;
}

.only-icon:hover:enabled {
  color: var(--f1-text);
}

.removes:hover:enabled {
  color: var(--f1-bad);
}
</style>

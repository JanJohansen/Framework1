<script setup lang="ts">
/** The sign of a severity, with its name for a screen reader. */
import { computed } from "vue";
import { severityOf } from "@f1/sdk";
import { SeveritySign } from "@f1/sdk/vue";

const { severity } = defineProps<{ severity: string }>();
const described = computed(() => severityOf(severity));
</script>

<template>
  <span class="mark"><SeveritySign :severity="severity" :label="described.name" /></span>
</template>

<style scoped>
.mark {
  font-size: var(--f1-text-large);
}
</style>

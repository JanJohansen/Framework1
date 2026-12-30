<script setup lang="ts">
/** The value of a port that F1 does not keep, which is followed while it is on a card: an event, with when it happened last, or a value that is only sent when somebody wants it. */
import { computed } from "vue";
import { valueText } from "@f1/sdk";
import type { CardPort } from "../types/ports.ts";
import { useOutputNow, whenText } from "./use-output.ts";

const { object, port } = defineProps<{ object: string; port: CardPort }>();
const now = useOutputNow(object, port.name);
const text = computed(() => {
  if (!port.output?.isEvent) return valueText(now.value?.value, port.output?.valueType) || "–";
  if (now.value?.ts === undefined) return "";
  const { value, ts } = now.value;
  return [value === undefined || value === null || value === true ? "" : valueText(value, port.output.valueType), whenText(ts)].filter(Boolean).join(", ");
});
</script>

<template>
  <span v-if="text" class="value">{{ text }}</span>
  <small v-else>nothing yet</small>
</template>

<style scoped>
.value {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  margin-left: auto;
  overflow-wrap: anywhere;
  text-align: right;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}
</style>

<script setup lang="ts">
/** One value in the heading of a group, such as the temperature of the room, with an icon or its name before it. */
import { computed } from "vue";
import { valueText } from "@f1/sdk";
import { Icon } from "@f1/sdk/vue";
import type { ShownValue } from "../types/layout.ts";
import { iconOfValue } from "./card-state.ts";
import { useObject } from "./use-object.ts";
import { useOutputNow } from "./use-output.ts";

// Another value is another component, since what is followed belongs to it.
const { value } = defineProps<{ value: ShownValue }>();
const { object, ports, isGone } = useObject(value.object);
const now = useOutputNow(value.object, value.output);
const port = computed(() => ports.value.find(({ name }) => name === value.output));
const icon = computed(() => port.value && iconOfValue(port.value));
const hasContact = computed(() => !isGone.value && object.value?.online !== false);
const text = computed(() => (hasContact.value ? valueText(now.value?.value, port.value?.output?.valueType) || "–" : "Does not answer"));
const about = computed(() => `${object.value?.name ?? value.object}: ${port.value?.label ?? value.output}`);
</script>

<template>
  <span class="heading-value" :class="{ lost: !hasContact }" :title="about"><Icon v-if="!hasContact" name="warning" /><Icon v-else-if="icon" :name="icon" /><span v-else class="label">{{ port?.label ?? value.output }}</span> {{ text }}</span>
</template>

<style scoped>
.heading-value {
  align-items: center;
  color: var(--f1-quiet);
  display: inline-flex;
  font-size: var(--f1-text-normal);
  font-variant-numeric: tabular-nums;
  font-weight: 400;
  gap: var(--f1-step);
  min-width: 0;
  white-space: nowrap;
}

.lost {
  color: var(--f1-bad);
}
</style>

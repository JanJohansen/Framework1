<script setup lang="ts">
/** A number as an arc that is filled from the lowest to the highest value, with the number in the middle. It is as large as there is room for. */
import { computed } from "vue";
import { valueText } from "@f1/sdk";
import type { GaugeLimits } from "../types/layout.ts";
import { shareOf } from "./gauge.ts";

const { value, limits, valueType, label } = defineProps<{ /** Missing when it is not known. */ value?: number; limits: GaugeLimits; valueType?: unknown; label: string }>();

const text = computed(() => valueText(value, valueType) || "–");
/** The unit is smaller and below, since there is little room beside a long number. */
const parts = computed(() => /^(-?[\d.]+) (\D+)$/.exec(text.value)?.slice(1) ?? [text.value]);
const share = computed(() => (value === undefined ? 0 : shareOf(value, limits)));
/** A half circle, whose length the browser counts as 100. */
const arc = "M10,50A40,40 0 0 1 90,50";
</script>

<template>
  <svg class="gauge" viewBox="3 3 94 61" role="img" :aria-label="`${label}: ${text}, between ${limits.min} and ${limits.max}`">
    <path class="track" :d="arc" />
    <path v-if="share > 0" class="filled" :d="arc" pathLength="100" :stroke-dasharray="`${share * 100} 200`" />
    <text class="number" x="50" y="41" :style="{ fontSize: `${Math.min(17, 88 / parts[0]!.length)}px` }">{{ parts[0] }}</text>
    <text v-if="parts[1]" class="unit" x="50" y="52">{{ parts[1] }}</text>
    <text class="limit" x="5" y="63">{{ limits.min }}</text>
    <text class="limit last" x="95" y="63">{{ limits.max }}</text>
  </svg>
</template>

<style scoped>
.gauge {
  display: block;
  height: 100%;
  width: 100%;
}

path {
  fill: none;
  stroke-width: 9;
}

.track {
  stroke: var(--f1-line);
}

.filled {
  stroke: var(--f1-series-1);
  transition: stroke-dasharray 0.3s;
}

text {
  fill: var(--f1-text);
  font-variant-numeric: tabular-nums;
  text-anchor: middle;
}

.number {
  font-weight: 600;
}

.unit,
.limit {
  fill: var(--f1-quiet);
  font-size: 10px;
}

.limit {
  text-anchor: start;
}

.last {
  text-anchor: end;
}

@media (prefers-reduced-motion: reduce) {
  .filled {
    transition: none;
  }
}
</style>

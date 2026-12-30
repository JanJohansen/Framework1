<script setup lang="ts">
/** What the page provides for `FittingText` of the SDK. */
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";

const { unit = "" } = defineProps<{ text: string; unit?: string }>();
const place = useTemplateRef("place");
const probe = useTemplateRef("probe");
/** In pixels. Until it has been measured, the text is not seen. */
const size = ref<number>();

/** The probe has the same text at this size, in pixels, and is not seen. */
const probeSize = 100;
/** Larger looks out of place, however large the card is. */
const largest = 96;
/** The room above and below the figures belongs to the line, and may stick out. */
const lineHeight = 0.9;

function fit() {
  const { clientWidth, clientHeight } = place.value!;
  if (clientWidth === 0 || clientHeight === 0) return;
  const { offsetWidth } = probe.value!;
  size.value = Math.floor(Math.min(largest, clientHeight / lineHeight, (clientWidth / Math.max(1, offsetWidth)) * probeSize));
}

// The probe also changes when the text or the font does, such as with another theme.
const observer = new ResizeObserver(fit);
onMounted(() => {
  observer.observe(place.value!);
  observer.observe(probe.value!);
  fit();
});
onBeforeUnmount(() => observer.disconnect());
</script>

<template>
  <span ref="place" class="fitting-text" data-frame>
    <span class="text" :style="size === undefined ? { visibility: 'hidden' } : { fontSize: `${size}px` }">{{ text }}<small v-if="unit">{{ ` ${unit}` }}</small></span>
    <span ref="probe" class="probe" :data-text="text" :data-unit="unit && ` ${unit}`" :style="{ fontSize: `${probeSize}px` }" aria-hidden="true" />
  </span>
</template>

<style scoped>
.fitting-text {
  align-items: end;
  display: flex;
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  position: relative;
}

.text,
.probe {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 0.95;
  white-space: pre;
}

/* Taken out of the flow, so that the text never decides how large its place is. */
.text {
  bottom: 0;
  left: 0;
  position: absolute;
  right: 0;
}

small,
.probe::after {
  color: var(--f1-quiet);
  font-size: 0.45em;
  font-weight: 400;
  letter-spacing: 0;
}

.probe {
  position: absolute;
  visibility: hidden;
}

.probe::before {
  content: attr(data-text);
}

.probe::after {
  content: attr(data-unit);
}
</style>

<script setup lang="ts">
/** How long ago an output was measured or an event happened. */
import { momentText } from "@f1/sdk";
import type { PortLine } from "./object-details.ts";
import { since, useNow } from "./time.ts";
import { useReading } from "./use-reading.ts";

const { port } = defineProps<{ port: PortLine }>();
const now = useNow();
const { reading } = useReading(() => port);
</script>

<template>
  <span v-if="reading.time !== undefined" :title="momentText(reading.time)">{{ since(reading.time, now) }}</span>
</template>

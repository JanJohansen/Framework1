<script setup lang="ts">
/** What `HistoryLink` of the SDK shows to other plugins: a button that opens the output in the browser. */
import { useOpenView } from "@f1/sdk/vue";
import { pathOf } from "./address.ts";
import { usualPeriod } from "./period.ts";

const { object, output, length = usualPeriod.length, to } = defineProps<{ object: string; output: string; length?: number; to?: number }>();
const openView = useOpenView();
const open = () => openView("history", pathOf({ part: "browse", shown: [{ object, output }], period: { length, ...(to !== undefined && { to }) } }));
</script>

<template>
  <button type="button" title="Shows it in History, where it can be compared with others and seen in more detail" @click="open">Open in History</button>
</template>

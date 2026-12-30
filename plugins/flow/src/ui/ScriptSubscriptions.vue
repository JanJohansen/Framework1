<script setup lang="ts">
/** How many objects a script subscribes to, since no links show it. Nothing is shown for one that subscribes to none. */
import { useF1 } from "@f1/sdk/vue";

const { address } = defineProps<{ address: string }>();
const count = useF1().subscribe(address as `${string}:${string}`);
</script>

<template>
  <p v-if="count.data" class="subscriptions">Subscribed to {{ count.data }} {{ count.data === 1 ? "object" : "objects" }}</p>
</template>

<style scoped>
.subscriptions {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  margin: 0;
}
</style>

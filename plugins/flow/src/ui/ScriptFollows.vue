<script setup lang="ts">
/** How many objects a script follows by itself, since no links show it. Nothing is shown for one that follows none. */
import { useF1 } from "@f1/sdk/vue";

const { address } = defineProps<{ address: string }>();
const count = useF1().subscribe(address as `${string}:${string}`);
</script>

<template>
  <p v-if="count.data" class="follows">Follows {{ count.data }} {{ count.data === 1 ? "object" : "objects" }} that the code finds</p>
</template>

<style scoped>
.follows {
  color: var(--f1-quiet);
  font-size: 0.85rem;
  margin: 0;
}
</style>

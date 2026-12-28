<script setup lang="ts">
/** Which version of F1 runs. The open page has the same, since it loads itself again when there is another, or says that it has to be. */
import { computed } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";

const update = useF1().subscribe("f1/update") as Subscription<LiveObject | undefined>;
const valueOf = (name: string) => update.data?.outputs?.[name]?.value as string | undefined;
/** As much of the ID of the commit as Git and GitHub show. */
const commit = computed(() => valueOf("version")?.slice(0, 7));
</script>

<template>
  <!-- Not there during development. -->
  <p v-if="commit" aria-label="Version of Framework1">Framework1 version <strong>{{ valueOf("release") ?? "without a name" }}</strong> <small>{{ commit }}</small></p>
</template>

<style scoped>
p {
  color: var(--f1-quiet);
  margin: 0 auto 0.75rem;
  max-width: 60rem;
}

strong {
  color: var(--f1-text);
  font-variant-numeric: tabular-nums;
}
</style>

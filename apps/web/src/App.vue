<script setup lang="ts">
import { computed } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { usePluginUis } from "./plugin-uis.ts";

const f1 = useF1();
const { uis, isLoaded } = usePluginUis(f1);
const views = computed(() => uis.value.flatMap(({ id, ui }) => (ui.view ? [{ id, view: ui.view }] : [])));

/** What the plugins show stays on the page without a connection, so it must say that nothing updates it. */
const problem = computed(() => {
  if (f1.connection === "connected") return undefined;
  if (f1.connection === "closed") return "Framework1 has closed the connection to this page. Reload the page to see the current values.";
  return "No connection to Framework1. The values may be outdated. Trying to connect again …";
});
</script>

<template>
  <main>
    <p v-if="problem" class="warning" role="status">{{ problem }}</p>
    <component :is="view" v-for="{ id, view } in views" :key="id" />
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="views.length === 0">No installed plugin has anything to show.</p>
  </main>
</template>

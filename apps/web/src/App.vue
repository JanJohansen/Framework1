<script setup lang="ts">
import { computed } from "vue";
import { useF1 } from "@f1/sdk/vue";
import PluginPlace from "./PluginPlace.vue";
import { usePluginUis } from "./plugin-uis.ts";

const f1 = useF1();
const { uis, isLoaded } = usePluginUis(f1);
/** Also those that could not be loaded, since they have a place too. */
const views = computed(() => uis.value.filter(({ ui, problem }) => ui?.view || problem !== undefined));
const outdated = computed(() => uis.value.filter(({ isOutdated }) => isOutdated).map(({ title }) => title));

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
    <p v-if="outdated.length > 0" class="warning" role="status">There is a new version of {{ outdated.join(" and ") }}. Reload the page to use it.</p>
    <PluginPlace v-for="{ id, title, ui, problem: failure } in views" :key="id" :title="title" :problem="failure">
      <component :is="ui.view" v-if="ui?.view" />
    </PluginPlace>
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="views.length === 0">No installed plugin has anything to show.</p>
  </main>
</template>

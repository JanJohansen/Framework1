<script setup lang="ts">
/** What `PluginPart` of the SDK shows, wherever the main frame uses it: a part of a plugin, in a place where the styles of that plugin count. */
import { computed, inject } from "vue";
import { SeveritySign, NavigationTemplate, usePage, type PluginPartName } from "@f1/sdk/vue";
import PluginPlace from "./PluginPlace.vue";
import { loadedUisKey } from "./plugin-uis.ts";

const { plugin, part } = defineProps<{ plugin: string; part: PluginPartName }>();
const uis = inject(loadedUisKey)!;
const page = usePage();
const loaded = computed(() => uis.value.find(({ name }) => name === plugin));
const component = computed(() => loaded.value?.ui?.[part]);
/** Left out when there is none, since a view that knows nothing about paths would otherwise get a property that it has not asked for. */
const properties = computed(() => (part === "view" && page.address?.plugin === plugin && page.address.path !== undefined ? { path: page.address.path } : {}));
</script>

<template>
  <PluginPlace v-if="loaded" :plugin="plugin" :title="loaded.title" :problem="loaded.problem">
    <component :is="component" v-if="component" v-bind="properties" />
    <NavigationTemplate v-else-if="part === 'navigation'" :title="loaded.title" />
    <template v-if="$slots.failed" #failed="{ problem }"><slot name="failed" :problem="problem" /></template>
    <template v-else-if="part === 'navigation'" #failed><NavigationTemplate :title="loaded.title"><template #badge><SeveritySign severity="alarm" label="Failed" /></template></NavigationTemplate></template>
  </PluginPlace>
</template>

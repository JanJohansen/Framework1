<script setup lang="ts">
/** The view of the plugin, with its three parts. Which one is open is in the web address, such as `#/notifications/log`. */
import { computed } from "vue";
import { TabsControl, useAccess, useF1, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import CurrentPart from "./CurrentPart.vue";
import LogPart from "./LogPart.vue";
import SourcesPart from "./SourcesPart.vue";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const access = useAccess(useF1());

const parts = [
  { value: "", name: "Current notifications" },
  { value: "log", name: "Notification log" },
  { value: "sources", name: "Sources" },
];
/** An address that cannot be understood leads to the first. */
const open = computed(() => parts.find(({ value }) => value === path)?.value ?? "");
</script>

<template>
  <ViewTemplate title="Notifications">
    <template #toolbar>
      <TabsControl :model-value="open" label="Part" :tabs="parts" @update:model-value="(part) => changePath(part)" />
    </template>
    <CurrentPart v-if="open === ''" :role="access.role" />
    <LogPart v-else-if="open === 'log'" />
    <SourcesPart v-else :access="access" />
  </ViewTemplate>
</template>

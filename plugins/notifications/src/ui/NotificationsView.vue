<script setup lang="ts">
/** The view of the plugin, with its three parts. Which one is open is in the web address, such as `#/notifications/log`. */
import { computed } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { TabsControl, useF1, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import CurrentPart from "./CurrentPart.vue";
import LogPart from "./LogPart.vue";
import SourcesPart from "./SourcesPart.vue";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const f1 = useF1();
const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
const isAdministrator = computed(() => me.data?.outputs?.administrator?.value === true);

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
    <CurrentPart v-if="open === ''" :is-administrator="isAdministrator" />
    <LogPart v-else-if="open === 'log'" />
    <SourcesPart v-else :can-change="isAdministrator && f1.connection === 'connected'" />
  </ViewTemplate>
</template>

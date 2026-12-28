<script setup lang="ts">
/** The view of the plugin, with its three parts. Which one is open is in the web address, such as `#/notifications/log`. */
import { computed } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1, useViewPath, ViewTemplate } from "@f1/sdk/vue";
import CurrentPart from "./CurrentPart.vue";
import LogPart from "./LogPart.vue";
import SourcesPart from "./SourcesPart.vue";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const f1 = useF1();
const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
const isAdministrator = computed(() => me.data?.outputs?.administrator?.value === true);

const parts = [
  { path: "", name: "Current notifications" },
  { path: "log", name: "Notification log" },
  { path: "sources", name: "Sources" },
];
/** An address that cannot be understood leads to the first. */
const open = computed(() => parts.find((part) => part.path === path)?.path ?? "");
</script>

<template>
  <ViewTemplate title="Notifications">
    <template #toolbar>
      <div class="parts" role="group" aria-label="Part">
        <button v-for="part in parts" :key="part.path" type="button" :aria-pressed="open === part.path" :class="{ selected: open === part.path }" @click="changePath(part.path)">{{ part.name }}</button>
      </div>
    </template>
    <CurrentPart v-if="open === ''" :is-administrator="isAdministrator" />
    <LogPart v-else-if="open === 'log'" />
    <SourcesPart v-else :can-change="isAdministrator && f1.connection === 'connected'" />
  </ViewTemplate>
</template>

<style scoped>
.parts {
  display: flex;
  gap: 0.25rem;
}

.selected {
  background: var(--f1-selected);
  outline: 1px solid var(--f1-accent);
}
</style>

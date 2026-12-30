<script setup lang="ts">
import { computed } from "vue";
import { isBuilt, open, page, pages } from "../view";
import Admin from "./Admin.vue";
import Dashboard from "./Dashboard.vue";
import Explorer from "./Explorer.vue";
const parts = { dashboard: Dashboard, explorer: Explorer, admin: Admin };
const items = computed(() => [pages.slice(0, 4), pages.slice(4)].map((group) => group.map((each) => ({ label: each.name, icon: `i-f1-${each.icon}`, active: page.value === each.key, disabled: !isBuilt(each.key), onSelect: () => open(each.key) }))));
</script>
<template>
  <UApp>
    <UDashboardGroup>
      <UDashboardSidebar collapsible resizable :default-size="15" :min-size="12">
        <template #header><span class="grid size-8 place-items-center rounded-md bg-primary font-bold text-inverted">H1</span><b class="truncate">Home 1</b></template>
        <template #default="{ collapsed }"><UNavigationMenu :items="items[0]" orientation="vertical" :collapsed="collapsed" /><UNavigationMenu :items="items[1]" orientation="vertical" :collapsed="collapsed" class="mt-auto" /></template>
        <template #footer><UBadge color="success" variant="subtle">Connected</UBadge></template>
      </UDashboardSidebar>
      <component :is="parts[page]" />
    </UDashboardGroup>
  </UApp>
</template>

<script setup lang="ts">
import { useDisplay } from "vuetify";
import Icon from "../Icon.vue";
import { onCount, turnAllOff } from "../home";
import { isBuilt, open, page, pages } from "../view";
import Admin from "./Admin.vue";
import Dashboard from "./Dashboard.vue";
import Explorer from "./Explorer.vue";
const parts = { dashboard: Dashboard, explorer: Explorer, admin: Admin };
const titles = { dashboard: "Living room", explorer: "Explorer", admin: "Admin" };
const { smAndDown } = useDisplay();
</script>
<template>
  <v-app>
    <v-navigation-drawer v-if="!smAndDown" permanent width="220">
      <v-list-item title="Home 1" subtitle="Connected" class="py-3"><template #prepend><v-avatar color="primary" rounded="lg" size="36"><b>H1</b></v-avatar></template></v-list-item>
      <v-divider />
      <v-list nav density="comfortable" color="primary"><v-list-item v-for="each in pages" :key="each.key" :title="each.name" :active="page === each.key" :disabled="!isBuilt(each.key)" @click="open(each.key)"><template #prepend><Icon :name="each.icon" class="me-4" /></template></v-list-item></v-list>
    </v-navigation-drawer>
    <v-app-bar flat border="b" density="comfortable">
      <v-app-bar-title>{{ titles[page] }}</v-app-bar-title>
      <template v-if="page === 'dashboard'"><v-chip v-if="!smAndDown" size="small" class="me-2">{{ onCount }} lamps on</v-chip><v-btn variant="text" @click="turnAllOff">Turn all off</v-btn><v-btn icon aria-label="Edit"><Icon name="pencil" /><v-tooltip activator="parent" location="bottom">Edit</v-tooltip></v-btn></template>
      <v-btn icon aria-label="Notifications"><Icon name="bell" /></v-btn>
    </v-app-bar>
    <v-main scrollable><component :is="parts[page]" /></v-main>
    <v-bottom-navigation v-if="smAndDown" :model-value="page" color="primary" grow><v-btn v-for="each in pages.filter(({ key }) => isBuilt(key))" :key="each.key" :value="each.key" @click="open(each.key)"><Icon :name="each.icon" /><span>{{ each.name }}</span></v-btn></v-bottom-navigation>
  </v-app>
</template>

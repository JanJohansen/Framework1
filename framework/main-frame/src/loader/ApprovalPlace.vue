<script setup lang="ts">
/** What a browser shows that has not been approved: the screen of the app if it has one, and otherwise that of F1, which also comes when that of the app fails. */
import type { EnterAdministratorCode } from "@f1/sdk";
import { appOfPage } from "./app-of-page.ts";
import { appPlace, appUi } from "./app-ui.ts";
import PluginPlace from "./PluginPlace.vue";
import WaitingScreen from "./WaitingScreen.vue";

const waiting = defineProps<{ code: string; enterAdministratorCode: EnterAdministratorCode; isDisabled: boolean; isRefused: boolean }>();
</script>

<template>
  <PluginPlace v-if="appUi.ui.approvalScreen" :plugin="appPlace" :title="appOfPage.title">
    <component :is="appUi.ui.approvalScreen" v-bind="waiting" :title="appOfPage.title" />
    <template #failed><WaitingScreen v-bind="waiting" /></template>
  </PluginPlace>
  <WaitingScreen v-else v-bind="waiting" />
</template>

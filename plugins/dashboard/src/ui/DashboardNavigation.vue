<script setup lang="ts">
/** The entry of the plugin in the navigation. It is always there, so it also tells the page about drafts, which stay while another view is open. */
import { Icon, NavigationTemplate, tellEditing } from "@f1/sdk/vue";
import { isAnyEdited } from "./drafts.ts";

tellEditing(isAnyEdited);
</script>

<template>
  <NavigationTemplate title="Dashboards">
    <template #icon>
      <Icon name="dashboard" />
    </template>
  </NavigationTemplate>
</template>

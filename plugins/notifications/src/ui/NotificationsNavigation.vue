<script setup lang="ts">
/** The entry of the plugin in the navigation. The bell in the footer says how many there are. */
import { Icon, NavigationTemplate } from "@f1/sdk/vue";
</script>

<template>
  <NavigationTemplate title="Notifications">
    <template #icon>
      <Icon name="bell" />
    </template>
  </NavigationTemplate>
</template>

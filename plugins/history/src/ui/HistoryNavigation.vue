<script setup lang="ts">
/** The entry of the plugin in the navigation. */
import { Icon, NavigationTemplate } from "@f1/sdk/vue";
</script>

<template>
  <NavigationTemplate title="History">
    <template #icon>
      <Icon name="chart" />
    </template>
  </NavigationTemplate>
</template>

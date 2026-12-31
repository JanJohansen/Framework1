<script setup lang="ts">
/** The entry of the plugin in the navigation. */
import { Icon, NavigationTemplate } from "@f1/sdk/vue";
import { microphonePath } from "./drawings.ts";
</script>

<template>
  <NavigationTemplate title="Speech">
    <template #icon><Icon :path="microphonePath" /></template>
  </NavigationTemplate>
</template>

<script setup lang="ts">
/** The entry of the plugin in the navigation. */
import { Icon, NavigationTemplate } from "@f1/sdk/vue";
import { loudspeakerPath } from "./drawings.ts";
</script>

<template>
  <NavigationTemplate title="Audio">
    <template #icon><Icon :path="loudspeakerPath" /></template>
  </NavigationTemplate>
</template>

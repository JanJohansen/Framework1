<script setup lang="ts">
/** The entry of Admin in the navigation. Its sign says from every page that a plugin fails, or else that something waits for an administrator. */
import { computed } from "vue";
import { Icon, SeveritySign, NavigationTemplate } from "@f1/sdk/vue";
import { useAdministration } from "./use-administration.ts";

const { waiting, failing, hasNewVersion, isLoaded } = useAdministration();
const texts = computed(() => [
  ...(failing.value.length > 0 ? [`${failing.value.map(({ title }) => title).join(", ")} ${failing.value.length === 1 ? "has" : "have"} a problem`] : []),
  ...(waiting.value.length > 0 ? [`${waiting.value.length} waiting for approval`] : []),
  ...(hasNewVersion.value ? ["There is a new version"] : []),
]);
</script>

<template>
  <NavigationTemplate title="Admin">
    <template #icon><Icon name="shield" /></template>
    <template v-if="isLoaded && texts.length > 0" #badge>
      <SeveritySign :severity="failing.length > 0 ? 'alarm' : 'warning'" :label="texts.join('. ')" />
    </template>
  </NavigationTemplate>
</template>

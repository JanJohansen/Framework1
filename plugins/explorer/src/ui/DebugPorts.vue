<script setup lang="ts">
/** The debug ports of the selected object, which are read only and are followed only while this is on the page, since they can cost their owner something. */
import { onScopeDispose } from "vue";
import MeasuredTime from "./MeasuredTime.vue";
import OutputValue from "./OutputValue.vue";
import PortRow from "./PortRow.vue";
import { useShownObject } from "./use-shown-object.ts";

const shown = useShownObject();
shown.isDebugOpen = true;
onScopeDispose(() => (shown.isDebugOpen = false));
</script>

<template>
  <!-- The name is as it is, since developers read it. -->
  <PortRow v-for="port in shown.debug" :key="`${port.role} ${port.name}`" :name="port.name" :description="port.description" :dimmed="!port.isPresent">
    <template #after-name><small class="role">{{ port.role }}</small></template>
    <OutputValue :port="port" is-debug />
    <small v-if="port.isPresent"><MeasuredTime :port="port" /></small>
  </PortRow>
</template>

<style scoped>
small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

.role {
  display: block;
  font-weight: normal;
}
</style>

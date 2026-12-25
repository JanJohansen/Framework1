<script setup lang="ts">
/** The view of the plugin: the list of flows, or the flow that the web address names. */
import { useViewPath } from "@f1/sdk/vue";
import FlowEditor from "./FlowEditor.vue";
import FlowList from "./FlowList.vue";

const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
</script>

<template>
  <FlowEditor v-if="path" :key="path" :flow-id="`flow/${path}`" @close="changePath()" />
  <FlowList v-else @open="changePath" />
</template>

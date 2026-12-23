<script setup lang="ts">
import { NodePort, NodeTemplate } from "@proto/flow-sdk";
const properties = defineProps<{ object: any }>();
const toggle = () => (properties.object.on = !properties.object.on);
</script>
<template>
  <!-- One big button instead of heading, inputs, outputs and body. The plugin chooses to keep one port. -->
  <NodeTemplate>
    <template #node><button class="big" @click="toggle">{{ object.on ? "ON" : "OFF" }}</button><NodePort name="on" output /></template>
  </NodeTemplate>
</template>

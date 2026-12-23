<script setup lang="ts">
import { NodeTemplate } from "@proto/flow-sdk";
defineProps<{ object: any }>();
</script>
<template>
  <!-- Empty templates, meant to remove the heading and the footer. -->
  <NodeTemplate>
    <template #title></template>
    <template #footer></template>
    <template #body>Only text</template>
  </NodeTemplate>
</template>

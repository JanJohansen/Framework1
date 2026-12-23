<script setup lang="ts">
import { NodeTemplate } from "@proto/flow-sdk";
const properties = defineProps<{ object: any }>();
</script>
<template>
  <!-- Only the body is replaced, so heading, inputs and outputs stay above the button. -->
  <NodeTemplate>
    <template #body><button class="below" @click="properties.object.on = !properties.object.on">Toggle</button></template>
  </NodeTemplate>
</template>

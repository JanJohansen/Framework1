<script setup lang="ts">
/** The look of a global push to talk in a flow and on a card: its button, which works in every browser that shows it. */
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
import RouterTalk from "./RouterTalk.vue";

defineProps<{ node: NodeInfo }>();
</script>

<template>
  <NodeTemplate :min-width="160" :min-height="80">
    <template #body="{ width, height }">
      <div class="body" :style="{ width: `${width}px`, height: `${height}px` }"><RouterTalk :id="node.objectId" is-compact /></div>
    </template>
  </NodeTemplate>
</template>

<style scoped>
.body {
  box-sizing: border-box;
  padding: calc(var(--f1-step) * 2);
}
</style>

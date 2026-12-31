<script setup lang="ts">
/** The look of the block Video. It reads the output that is linked to it, so it shows something before the flow is deployed, and the camera runs only while the node is seen. */
import { computed } from "vue";
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
import { VideoPicture } from "@f1/sdk/vue";

const { node } = defineProps<{ node: NodeInfo }>();
const source = computed(() => node.sources.video?.[0]);
</script>

<template>
  <NodeTemplate :min-width="160" :min-height="90">
    <template #input:video>
      <span class="name" :title="source && `${source.nodeName}, ${source.label}`">{{ source ? source.nodeName : "Video" }}</span>
    </template>
    <template #body>
      <VideoPicture v-if="source" :address="source.address" :label="`${source.nodeName}, ${source.label}`" />
      <p v-else>Link a video to it</p>
    </template>
  </NodeTemplate>
</template>

<style scoped>
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

p {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  margin: calc(var(--f1-step) * 4);
  text-align: center;
}
</style>

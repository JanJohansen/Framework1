<script setup lang="ts">
/** The look of the block Button: the whole node is one button. A click presses it, and dragging it moves the node. */
import { ref } from "vue";
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
import { useF1 } from "@f1/sdk/vue";

const { node } = defineProps<{ node: NodeInfo }>();
const f1 = useF1();
const failure = ref("");

async function press() {
  failure.value = "";
  await f1.call(`${node.objectId}:calls.press`).catch((error: Error) => (failure.value = error.message));
}
</script>

<template>
  <NodeTemplate :min-width="80" :min-height="60">
    <template #node>
      <button type="button" class="press" :disabled="!node.object" :title="node.object ? failure || undefined : 'It works when the flow has been deployed'" @click="press">
        {{ node.name }}
        <small v-if="!node.object">Not deployed</small>
        <small v-else-if="failure" role="alert">{{ failure }}</small>
      </button>
    </template>
    <template #calls />
  </NodeTemplate>
</template>

<style scoped>
.press {
  align-content: center;
  background: var(--f1-accent);
  border: none;
  border-radius: 0.35rem;
  color: var(--f1-on-accent);
  display: grid;
  /* On a small card, the letters are smaller. In a flow it is always 1rem, since there is no container. */
  font-size: clamp(0.7rem, 22cqi, 1rem);
  font-weight: 600;
  height: calc(100% - 12px);
  inset: 6px;
  justify-items: center;
  min-height: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  padding: 0 min(0.9rem, 8%);
  position: absolute;
  transition: scale 0.08s;
  width: calc(100% - 12px);
}

.press:active:enabled {
  scale: 0.97;
}

.press:disabled {
  background: var(--f1-raised);
  color: var(--f1-quiet);
}

small {
  font-size: 0.72rem;
  font-weight: 400;
}
</style>

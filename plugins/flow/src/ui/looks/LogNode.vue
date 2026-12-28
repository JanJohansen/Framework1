<script setup lang="ts">
/** The look of the block Log: a button that clears it, and its lines. The lines are subscribed to only while the block exists, since F1 has none before the flow is deployed. */
import { computed, ref } from "vue";
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
import { useF1 } from "@f1/sdk/vue";
import LogLines from "./LogLines.vue";

const { node } = defineProps<{ node: NodeInfo }>();
const f1 = useF1();
const failure = ref("");
const isDeployed = computed(() => node.object !== undefined);

async function clear() {
  failure.value = "";
  await f1.call(`${node.objectId}:calls.clear`).catch((error: Error) => (failure.value = error.message));
}
</script>

<template>
  <NodeTemplate :min-width="200" :min-height="80">
    <template #title>
      <div class="title">
        <strong :title="node.name">{{ node.name }}</strong>
        <button type="button" class="clear" :disabled="!isDeployed" title="Removes all lines, for everybody" @click="clear">Clear</button>
      </div>
    </template>
    <template #body>
      <div class="log">
        <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
        <LogLines v-if="isDeployed" :address="`${node.objectId}:outputs._lines.value`" :time-format="String(node.settings.time)" :label="node.name" />
        <p v-else>Works when the flow has been deployed</p>
      </div>
    </template>
  </NodeTemplate>
</template>

<style scoped>
.title {
  align-items: center;
  display: flex;
  flex: 1;
  gap: 0.5rem;
  justify-content: space-between;
  min-width: 0;
}

strong {
  font-size: 0.85rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.clear {
  flex: none;
  font-size: 0.72rem;
  min-height: 0;
  padding: 0.1rem 0.5rem;
}

.log {
  display: flex;
  flex-direction: column;
  height: 100%;
}

p {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0.4rem 0.6rem;
}

.failure {
  color: var(--f1-bad);
}
</style>

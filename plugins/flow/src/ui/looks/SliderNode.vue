<script setup lang="ts">
/** The look of the block Slider: a heading, and a slider that is as wide as the node. */
import { computed, ref } from "vue";
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
import { SliderControl, useF1 } from "@f1/sdk/vue";

const { node } = defineProps<{ node: NodeInfo }>();
const f1 = useF1();
const failure = ref("");
const value = computed(() => node.object?.outputs.value?.value as number | undefined);
const unit = computed(() => (node.settings.unit as string) || undefined);

async function move(wanted: number) {
  failure.value = "";
  await f1.patch(node.objectId, { inputs: { value: { value: wanted } } }).catch((error: Error) => (failure.value = error.message));
}
</script>

<template>
  <NodeTemplate marks-only :min-width="200" :min-height="56">
    <template #inputs />
    <template #body>
      <div class="slide">
        <SliderControl :label="node.name" :min="node.settings.min as number" :max="node.settings.max as number" :step="node.settings.step as number" :unit="unit" :model-value="value" :disabled="!node.object" @update:model-value="move" />
        <small v-if="!node.object">Works when the flow has been deployed</small>
        <small v-else-if="failure" class="failure" role="alert">{{ failure }}</small>
      </div>
    </template>
  </NodeTemplate>
</template>

<style scoped>
.slide {
  --f1-slider-columns: minmax(3rem, 1fr) minmax(3.6rem, auto);
  align-content: center;
  box-sizing: border-box;
  display: grid;
  font-size: 0.85rem;
  height: 100%;
  padding: 0 1.2rem 0 0.8rem;
}

small {
  color: var(--f1-quiet);
  font-size: 0.72rem;
}

.failure {
  color: var(--f1-bad);
}
</style>

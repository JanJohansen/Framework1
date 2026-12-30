<script setup lang="ts">
/** The tank as a node in a flow: how full it is, with buttons for the wanted level, below the usual ports. Its service code is left out. */
import { computed } from "vue";
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
import { useInputs } from "./use-inputs.ts";

const { node } = defineProps<{ node: NodeInfo }>();
const { problems, valueOf, set } = useInputs(node.objectId, () => node.object);
const level = computed(() => node.object?.outputs.level?.value as number | undefined);
const target = computed(() => valueOf("target") as number | undefined);
const isWorking = computed(() => node.object?.outputs.running?.value === true);
const step = (by: number) => target.value !== undefined && set("target", Math.min(90, Math.max(10, target.value + by)));
</script>

<template>
  <NodeTemplate :min-width="220" :min-height="70">
    <template #output:serviceCode />
    <template #body>
      <div class="level" :class="{ working: isWorking }">
        <strong>{{ level === undefined ? "–" : level.toFixed(1) }}<small>% full</small></strong>
        <span class="wanted" :title="problems[0]">
          <button type="button" aria-label="Less" :disabled="target === undefined" @click="step(-5)">−</button>
          <span>{{ target === undefined ? "–" : `${target} %` }}</span>
          <button type="button" aria-label="More" :disabled="target === undefined" @click="step(5)">+</button>
        </span>
      </div>
    </template>
  </NodeTemplate>
</template>

<style scoped>
.level {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  box-sizing: border-box;
  display: flex;
  height: 100%;
  justify-content: space-between;
  padding: 0 calc(var(--f1-step) * 3.5);
}

.working {
  box-shadow: inset 0 -3px var(--f1-accent);
}

strong {
  font-size: var(--f1-text-title);
  font-variant-numeric: tabular-nums;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: 400;
  margin-left: var(--f1-step);
}

.wanted {
  align-items: center;
  display: flex;
  font-variant-numeric: tabular-nums;
  gap: calc(var(--f1-step) * 2);
}

button {
  min-width: 2rem;
  padding: 0;
}
</style>

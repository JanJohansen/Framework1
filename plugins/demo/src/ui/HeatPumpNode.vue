<script setup lang="ts">
/** The heat pump as a node in a flow: how warm it is inside, with buttons for the wanted temperature, below the usual ports. Its service code is left out. */
import { computed } from "vue";
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
import { useInputs } from "./use-inputs.ts";

const { node } = defineProps<{ node: NodeInfo }>();
const { problems, valueOf, set } = useInputs(node.objectId, () => node.object);
const indoor = computed(() => node.object?.outputs.indoor?.value as number | undefined);
const target = computed(() => valueOf("target") as number | undefined);
const isWorking = computed(() => node.object?.outputs.running?.value === true);
const step = (by: number) => target.value !== undefined && set("target", Math.min(28, Math.max(15, target.value + by)));
</script>

<template>
  <NodeTemplate :min-width="220" :min-height="70">
    <template #output:serviceCode />
    <template #body>
      <div class="climate" :class="{ working: isWorking }">
        <strong>{{ indoor === undefined ? "–" : indoor.toFixed(1) }}<small>°C inside</small></strong>
        <span class="wanted" :title="problems[0]">
          <button type="button" aria-label="Colder" :disabled="target === undefined" @click="step(-1)">−</button>
          <span>{{ target === undefined ? "–" : `${target}°` }}</span>
          <button type="button" aria-label="Warmer" :disabled="target === undefined" @click="step(1)">+</button>
        </span>
      </div>
    </template>
  </NodeTemplate>
</template>

<style scoped>
.climate {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  box-sizing: border-box;
  display: flex;
  height: 100%;
  justify-content: space-between;
  padding: 0 0.9rem;
}

.working {
  box-shadow: inset 0 -3px var(--f1-accent);
}

strong {
  font-size: 1.4rem;
  font-variant-numeric: tabular-nums;
}

small {
  color: var(--f1-quiet);
  font-size: 0.72rem;
  font-weight: 400;
  margin-left: 0.3rem;
}

.wanted {
  align-items: center;
  display: flex;
  font-variant-numeric: tabular-nums;
  gap: 0.5rem;
}

button {
  min-width: 2rem;
  padding: 0;
}
</style>

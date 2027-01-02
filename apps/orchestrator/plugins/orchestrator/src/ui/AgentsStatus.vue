<script setup lang="ts">
/** In the footer: the harnesses that run, and how many agents each of them has. */
import { computed } from "vue";
import { StatusTemplate, useCanOpenView, useF1 } from "@f1/sdk/vue";

const f1 = useF1();
const canOpenAgents = useCanOpenView("orchestrator");
const types = f1.subscribe({ type: "harness-type@1", online: true }, ["outputs.usable.value", "outputs.problem.value"]);
const running = f1.subscribe({ type: "harness@1", online: true }, ["outputs.running.value"]);
const shown = computed(() => Object.entries(types.data).map(([id, { name, outputs }]) => {
  const owner = id.split("/")[0]!;
  const count = Object.entries(running.data).filter(([each, { outputs }]) => each.startsWith(`${owner}/`) && outputs?.running?.value === true).length;
  return { id, name: name ?? owner, count, problem: outputs?.usable?.value === true ? undefined : String(outputs?.problem?.value ?? "It cannot be used now") };
}).filter(({ count }) => count > 0));
</script>

<template>
  <StatusTemplate v-if="canOpenAgents" :is-problem="shown.some(({ problem }) => problem !== undefined)">
    <span v-for="{ id, name, count, problem } in shown" :key="id" class="harness" :title="problem"><i :class="{ bad: problem }" />{{ name }}: {{ problem ? "cannot be used" : count === 1 ? "1 agent" : `${count} agents` }}</span>
  </StatusTemplate>
</template>

<style scoped>
.harness { align-items: center; display: inline-flex; gap: calc(var(--f1-step) * 1.5); margin-right: calc(var(--f1-step) * 4); }
i { background: var(--f1-good); border-radius: 50%; height: 0.5rem; width: 0.5rem; }
.bad { background: var(--f1-warning); }
</style>

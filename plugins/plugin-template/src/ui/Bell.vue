<script setup lang="ts">
/** Its own tab "Control", with something large at the top and a list that only this object needs. The greeting is changed in the generic tab "Configuration". */
import { Card, HistoryGraph, ObjectTemplate, PortTable } from "@f1/explorer-sdk";
import { useF1 } from "@f1/sdk/vue";
import { useAsking } from "./use-asking.ts";

const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const { failure, isAsking, ask } = useAsking();
const press = () => ask(() => f1.call(`${id}:calls.press`));
</script>

<template>
  <ObjectTemplate>
    <template #control="{ object }">
      <div class="bell" :class="{ ringing: object.outputs.ringing?.value === true }">
        <button type="button" :disabled="isAsking" aria-label="Press the bell" @click="press">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v4l-2 4h16l-2-4V9a6 6 0 0 0-6-6Zm-2 16a2 2 0 0 0 4 0" /></svg>
        </button>
        <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
        <p v-else role="status">{{ object.outputs.ringing?.value === true ? "Ringing" : "Press it to see what happens" }}</p>
      </div>
      <PortTable :ports="['ringing']" />
      <Card title="Pressed, the last day" spaced><HistoryGraph output="pressed" /></Card>
    </template>
  </ObjectTemplate>
</template>

<style scoped>
.bell {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  justify-items: center;
  padding: calc(var(--f1-step) * 4);
}

button {
  background: var(--f1-card);
  border: 2px solid var(--f1-border);
  border-radius: 50%;
  color: var(--f1-text);
  display: grid;
  height: 7rem;
  padding: 0;
  place-items: center;
  width: 7rem;
}

svg {
  fill: none;
  height: 3.25rem;
  stroke: currentColor;
  stroke-linejoin: round;
  stroke-width: 1.5;
  width: 3.25rem;
}

p {
  color: var(--f1-quiet);
  margin: 0;
}

.failure {
  color: var(--f1-bad);
}

.ringing button {
  border-color: var(--f1-accent);
  color: var(--f1-accent);
}

.ringing svg {
  animation: swing 0.25s ease-in-out infinite alternate;
}

@keyframes swing {
  from {
    transform: rotate(-14deg);
  }
  to {
    transform: rotate(14deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ringing svg {
    animation: none;
  }
}
</style>

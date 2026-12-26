<script setup lang="ts">
/**
 * Replaces the tab "Control" with one of its own: a drawing of what the pump does, buttons for full power, a graph of the day, and the usual table with the
 * ports that are left, without the service code. It also removes the tab "Links". The other tabs are as the Explorer shows them.
 */
import { Card, HistoryGraph, ObjectTemplate, PortTable, Row } from "@f1/explorer-sdk";
import type { LiveObject } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { useAsking } from "./use-asking.ts";

const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const { failure, isAsking, ask } = useAsking();
const boost = (minutes: number) => ask(() => f1.call(`${id}:calls.boost`, { minutes }));

const numberOf = (object: LiveObject, output: string) => Number(object.outputs[output]?.value ?? 0);
const degrees = (object: LiveObject, output: string) => `${numberOf(object, output).toFixed(1)} °C`;

/** The ports of the table. */
const ports = ["on", "target", "mode", "outdoor", "indoor", "power", "running"];

/** What the pump does, in a few words. */
function summaryOf(object: LiveObject): string {
  if (object.outputs.on?.value !== true) return "Turned off";
  if (object.outputs.running?.value !== true) return "Resting";
  return object.outputs.mode?.value === "cool" ? "Cooling the house" : "Heating the house";
}
</script>

<template>
  <ObjectTemplate>
    <template #control="{ object }">
      <div class="house" :class="{ working: object.outputs.running?.value === true }">
        <span>Outside<strong>{{ degrees(object, "outdoor") }}</strong></span>
        <span class="pump"><span class="flow" aria-hidden="true"></span>{{ summaryOf(object) }}</span>
        <span>Inside<strong>{{ degrees(object, "indoor") }}</strong></span>
      </div>
      <Card title="Full power">
        <Row name="For how long" description="Warms the house as fast as it can">
          <span class="boosts">
            <button v-for="minutes in [15, 30, 60]" :key="minutes" type="button" :disabled="isAsking" @click="boost(minutes)">{{ minutes }} min</button>
          </span>
          <template v-if="failure" #below><p class="failure" role="alert">{{ failure }}</p></template>
        </Row>
      </Card>
      <PortTable :ports="ports" />
      <Card title="Inside, the last day" spaced><HistoryGraph output="indoor" /></Card>
    </template>
    <template #links />
  </ObjectTemplate>
</template>

<style scoped>
.house {
  align-items: center;
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-radius);
  display: grid;
  gap: 1rem;
  grid-template-columns: auto 1fr auto;
  padding: 1rem;
}

.house > span {
  color: var(--f1-quiet);
  display: grid;
  font-size: 0.85rem;
  gap: 0.2rem;
  justify-items: center;
  text-align: center;
}

.house strong {
  color: var(--f1-text);
  font-size: 1.35rem;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  white-space: nowrap;
}

/* The heat that is moved, from the left to the right. */
.flow {
  background: var(--f1-line);
  border-radius: 1rem;
  height: 0.35rem;
  justify-self: stretch;
}

.pump {
  min-width: 0;
}

.working .flow {
  animation: flow 1.2s linear infinite;
  background: repeating-linear-gradient(90deg, var(--f1-accent) 0 0.75rem, var(--f1-line) 0.75rem 1.5rem);
}

@keyframes flow {
  to {
    background-position-x: 1.5rem;
  }
}

.boosts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  justify-content: flex-end;
}

.failure {
  color: var(--f1-bad);
  margin: 0;
}

@media (prefers-reduced-motion: reduce) {
  .working .flow {
    animation: none;
  }
}
</style>

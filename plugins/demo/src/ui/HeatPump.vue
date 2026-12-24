<script setup lang="ts">
/**
 * The generic look with some changes: parts that are replaced (`output:outdoor` and `call:boost`), removed (`output:serviceCode` and `subscribers`)
 * and added (`top`, `besidePort`, `belowPort` and `belowOutputs`). Everything else is as the Explorer shows it.
 */
import { Card, HistoryGraph, ObjectTemplate, Row } from "@f1/explorer-sdk";
import type { LiveObject } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { useAsking } from "./use-asking.ts";

const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const { failure, isAsking, ask } = useAsking();
const boost = (minutes: number) => ask(() => f1.call(`${id}:calls.boost`, { minutes }));

const numberOf = (object: LiveObject, output: string) => Number(object.outputs[output]?.value ?? 0);
const degrees = (object: LiveObject, output: string) => `${numberOf(object, output).toFixed(1)} °C`;

/** Where a temperature is on a scale from -10 to 30 °C, in percent. */
const placeOf = (temperature: number) => Math.max(0, Math.min(100, ((temperature + 10) / 40) * 100));

/** What the pump does, in a few words. */
function summaryOf(object: LiveObject): string {
  if (object.outputs.on?.value !== true) return "Turned off";
  if (object.outputs.running?.value !== true) return "Resting";
  return object.outputs.mode?.value === "cool" ? "Cooling the house" : "Heating the house";
}
</script>

<template>
  <ObjectTemplate>
    <template #top="{ object }">
      <div class="house" :class="{ working: object.outputs.running?.value === true }">
        <span>Outside<strong>{{ degrees(object, "outdoor") }}</strong></span>
        <span class="pump"><span class="flow" aria-hidden="true"></span>{{ summaryOf(object) }}</span>
        <span>Inside<strong>{{ degrees(object, "indoor") }}</strong></span>
      </div>
    </template>

    <template #output:outdoor="{ object, port }">
      <Row :name="port.label" :description="port.description">
        {{ degrees(object, port.name) }}
        <template #below>
          <div class="scale" aria-hidden="true"><span :style="{ left: `${placeOf(numberOf(object, port.name))}%` }"></span></div>
        </template>
      </Row>
    </template>
    <template #output:serviceCode />
    <template #subscribers />

    <template #call:boost="{ port }">
      <Row :name="port.label" :description="port.description">
        <span class="boosts">
          <button v-for="minutes in [15, 30, 60]" :key="minutes" type="button" :disabled="isAsking" @click="boost(minutes)">{{ minutes }} min</button>
        </span>
        <template v-if="failure" #below><p class="failure" role="alert">{{ failure }}</p></template>
      </Row>
    </template>

    <template #besidePort="{ object, port }">
      <span v-if="port.name === 'indoor' && object.outputs.running?.value === true" class="direction" :title="object.outputs.mode?.value === 'cool' ? 'It is getting colder' : 'It is getting warmer'">
        {{ object.outputs.mode?.value === "cool" ? "↓" : "↑" }}
      </span>
    </template>
    <template #belowPort="{ object, port }">
      <meter v-if="port.type === 'output' && port.name === 'power'" min="0" max="3000" :value="numberOf(object, 'power')" :aria-label="port.label"></meter>
    </template>
    <template #belowOutputs>
      <Card title="Inside, the last day" spaced><HistoryGraph output="indoor" /></Card>
    </template>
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

.scale {
  background: linear-gradient(90deg, light-dark(#2563eb, #5890ff), var(--f1-line) 45%, light-dark(#c2410c, #fb923c));
  border-radius: 1rem;
  height: 0.35rem;
  margin: 0.5rem 0.4rem;
  position: relative;
}

.scale span {
  background: var(--f1-text);
  border: 2px solid var(--f1-card);
  border-radius: 50%;
  box-sizing: border-box;
  height: 1rem;
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 1rem;
}

.boosts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  justify-content: flex-end;
}

.direction {
  color: var(--f1-accent);
  font-weight: 700;
}

meter {
  display: block;
  height: 0.75rem;
  width: 100%;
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

<script setup lang="ts">
/**
 * A look that is entirely its own, for the same type as `HeatPump.vue`. It does not use the template of the object, and follows the object itself, as any
 * other program does. The controls and the graph are those that the rest of F1 has.
 */
import { computed } from "vue";
import { Card, HistoryGraph } from "@f1/explorer-sdk";
import type { LiveObject, Subscription } from "@f1/sdk";
import { ChoiceControl, SliderControl, SwitchControl, useF1 } from "@f1/sdk/vue";
import { heatPump } from "../types/index.ts";
import { useInputs } from "./use-inputs.ts";

const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const live = f1.subscribe(id) as Subscription<LiveObject | undefined>;
const { problems, valueOf, set } = useInputs(id, () => live.data);

const outputs = computed(() => live.data?.outputs ?? {});
const isOn = computed(() => valueOf("on") === true);
const target = computed(() => Number(valueOf("target") ?? lowest));
const indoor = computed(() => Number(outputs.value.indoor?.value ?? lowest));
const mode = computed(() => String(valueOf("mode") ?? ""));

const { min: lowest, max: highest } = heatPump.inputs.target.valueType;
const { choices } = heatPump.inputs.mode.valueType;

/** The dial goes three quarters of the way around, and begins at the lower left. */
const radius = 80;
const around = 2 * Math.PI * radius;
const shareOf = (temperature: number) => Math.max(0, Math.min(1, (temperature - lowest) / (highest - lowest)));
const lengthOf = (share: number) => `${share * 0.75 * around} ${around}`;
const markAngle = computed(() => 135 + shareOf(target.value) * 270);
</script>

<template>
  <section class="panel" :class="{ off: !isOn }">
    <header>
      <h2>{{ live.data?.name }}</h2>
      <SwitchControl label="On" :model-value="isOn" @update:model-value="set('on', $event)" />
    </header>
    <svg viewBox="-100 -100 200 185" role="img" :aria-label="`${indoor} °C inside, and ${target} °C is wanted`">
      <g transform="rotate(135)">
        <circle class="track" :r="radius" :stroke-dasharray="lengthOf(1)" />
        <circle v-if="shareOf(indoor) > 0" class="filled" :r="radius" :stroke-dasharray="lengthOf(shareOf(indoor))" />
      </g>
      <line class="mark" :x1="radius - 13" :x2="radius + 13" :transform="`rotate(${markAngle})`" />
      <text class="indoor" y="10">{{ indoor.toFixed(1) }}°</text>
      <text class="wanted" y="36">{{ isOn ? `${target}° wanted` : "Turned off" }}</text>
    </svg>
    <div class="controls">
      <label for="demo-target">Wanted</label>
      <SliderControl id="demo-target" label="Wanted temperature" :min="lowest" :max="highest" :step="0.5" unit="°C" :disabled="!isOn" :model-value="target" @update:model-value="set('target', $event)" />
      <label for="demo-mode">Mode</label>
      <ChoiceControl id="demo-mode" label="Mode" :choices="choices" :disabled="!isOn" :model-value="mode" @update:model-value="set('mode', $event)" />
    </div>
    <p v-if="live.data?.online === false" role="status">It is offline, so this may be outdated.</p>
    <p v-for="problem in problems" :key="problem" class="failure" role="alert">{{ problem }}</p>
  </section>
  <Card title="Power, the last day" spaced><HistoryGraph output="power" /></Card>
</template>

<style scoped>
.panel {
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: 1.25rem;
  display: grid;
  gap: 1rem;
  justify-items: center;
  padding: 1.25rem;
}

header {
  align-items: center;
  display: flex;
  gap: 1rem;
  justify-content: space-between;
  width: 100%;
}

h2 {
  font-size: 1.25rem;
  margin: 0;
}

svg {
  max-width: 20rem;
  width: 100%;
}

circle {
  fill: none;
  stroke-linecap: round;
  stroke-width: 14;
}

.track {
  stroke: var(--f1-raised);
}

.filled {
  stroke: var(--f1-accent);
}

.mark {
  stroke: var(--f1-text);
  stroke-linecap: round;
  stroke-width: 4;
}

.off .filled {
  stroke: var(--f1-border);
}

text {
  fill: var(--f1-text);
  text-anchor: middle;
}

.indoor {
  font-size: 40px;
  font-weight: 600;
}

.wanted {
  fill: var(--f1-quiet);
  font-size: 14px;
}

.controls {
  align-items: center;
  display: grid;
  gap: 0.75rem 1rem;
  grid-template-columns: auto auto;
  max-width: 100%;
}

label {
  color: var(--f1-quiet);
}

p {
  color: var(--f1-quiet);
  margin: 0;
}

.failure {
  color: var(--f1-bad);
}
</style>

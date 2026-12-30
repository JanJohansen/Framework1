<script setup lang="ts">
/**
 * A look that is entirely its own, for the same type as `Tank.vue`. It does not use the template of the object, and follows the object itself, as any
 * other program does. The controls and the graph are those that the rest of F1 has.
 */
import { computed } from "vue";
import { Card, HistoryGraph } from "@f1/explorer-sdk";
import type { LiveObject, Subscription } from "@f1/sdk";
import { ChoiceControl, ProblemText, SliderControl, SwitchControl, useF1 } from "@f1/sdk/vue";
import { tank } from "../types/index.ts";
import { useInputs } from "./use-inputs.ts";

const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const live = f1.subscribe(id) as Subscription<LiveObject | undefined>;
const { problems, valueOf, set } = useInputs(id, () => live.data);

const outputs = computed(() => live.data?.outputs ?? {});
const isOn = computed(() => valueOf("on") === true);
const target = computed(() => Number(valueOf("target") ?? lowest));
const level = computed(() => Number(outputs.value.level?.value ?? lowest));
const mode = computed(() => String(valueOf("mode") ?? ""));

const { min: lowest, max: highest } = tank.inputs.target.valueType;
const { choices } = tank.inputs.mode.valueType;

/** The dial goes three quarters of the way around, and begins at the lower left. */
const radius = 80;
const around = 2 * Math.PI * radius;
const shareOf = (level: number) => Math.max(0, Math.min(1, (level - lowest) / (highest - lowest)));
const lengthOf = (share: number) => `${share * 0.75 * around} ${around}`;
const markAngle = computed(() => 135 + shareOf(target.value) * 270);
</script>

<template>
  <section class="panel" :class="{ off: !isOn }">
    <header>
      <h2>{{ live.data?.name }}</h2>
      <SwitchControl label="On" :model-value="isOn" @update:model-value="set('on', $event)" />
    </header>
    <svg viewBox="-100 -100 200 185" role="img" :aria-label="`${level} % full, and ${target} % is wanted`">
      <g transform="rotate(135)">
        <circle class="track" :r="radius" :stroke-dasharray="lengthOf(1)" />
        <circle v-if="shareOf(level) > 0" class="filled" :r="radius" :stroke-dasharray="lengthOf(shareOf(level))" />
      </g>
      <line class="mark" :x1="radius - 13" :x2="radius + 13" :transform="`rotate(${markAngle})`" />
      <text class="level" y="10">{{ level.toFixed(0) }} %</text>
      <text class="wanted" y="36">{{ isOn ? `${target} % wanted` : "Turned off" }}</text>
    </svg>
    <div class="controls">
      <label for="tank-target">Wanted</label>
      <SliderControl id="tank-target" label="Wanted level" :min="lowest" :max="highest" :step="1" unit="%" :disabled="!isOn" :model-value="target" @update:model-value="set('target', $event)" />
      <label for="tank-mode">Mode</label>
      <ChoiceControl id="tank-mode" label="Mode" :choices="choices" :disabled="!isOn" :model-value="mode" @update:model-value="set('mode', $event)" />
    </div>
    <ProblemText v-if="live.data?.online === false" title="It does not answer">What is seen here is how it was before.</ProblemText>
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

.level {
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

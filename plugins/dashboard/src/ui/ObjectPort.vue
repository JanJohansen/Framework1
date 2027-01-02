<script setup lang="ts">
/** One port on the card of an object: its name with the control that sets it, or with its value, or a button that runs a call. */
import { computed, ref } from "vue";
import { colorText, controlFor, momentText, problemWithValue, standardTypeOf, valueText } from "@f1/sdk";
import { ValueControl, VideoPicture } from "@f1/sdk/vue";
import { useCard } from "./card-frame.ts";
import FollowedValue from "./FollowedValue.vue";
import { isPresent, type CardPort } from "../types/ports.ts";

const { port } = defineProps<{ port: CardPort; /** The heading of the card says the value already, so that it is not beside the slider too. */ isInHeading?: boolean }>();
const { card, shown } = useCard();

const object = computed(() => shown.object.value);
const isThere = computed(() => isPresent(port, object.value));
/** Without contact, nobody would hear what is asked for. */
const canAsk = computed(() => object.value?.online === true && isThere.value);
const canSet = computed(() => shown.whyNotUsed.value === undefined && port.input !== undefined && object.value?.inputs?.[port.name] !== undefined);
const control = computed(() => (port.input ? controlFor(port.input.valueType) : undefined));
const isSlider = computed(() => {
  if (!port.input || !canSet.value || control.value !== "number") return false;
  const { min, max } = standardTypeOf(port.input.valueType);
  return min !== undefined && max !== undefined;
});
const value = computed(() => shown.valueOf(port.name));
const state = computed(() => object.value?.outputs[port.name]);
/** What is not kept has to be followed by itself. */
const isFollowed = computed(() => port.output?.isEvent === true || state.value?.onDemand === true);
const colour = computed(() => colorText(value.value));

/** A text is sent when the user is done with it, and everything else at once. */
const written = ref<unknown>();
const problem = ref("");
async function set(given: unknown) {
  if (control.value === "text") return void (written.value = given);
  await send(given);
}
async function send(given: unknown) {
  problem.value = problemWithValue(port.input!.valueType, given) ?? "";
  if (problem.value !== "") return;
  written.value = undefined;
  await shown.set(port.name, given);
}

const isRunning = ref(false);
async function run() {
  isRunning.value = true;
  await shown.run(port.name);
  isRunning.value = false;
}
</script>

<template>
  <div class="port" :class="{ slider: isSlider, 'in-heading': isInHeading }" :title="port.description">
    <div v-if="port.isVideo" class="video"><VideoPicture :address="`${card.object}:outputs.${port.name}`" :label="`${port.label} of ${card.name ?? object?.name ?? card.object}`" /></div>
    <button v-else-if="port.isCall" type="button" class="call" :disabled="!canAsk || isRunning || !shown.mayRun(port.name)" @click="run">{{ port.label }}</button>
    <template v-else>
      <span class="label">{{ port.label }}</span>
      <small v-if="!isThere">not there right now</small>
      <span v-else-if="canSet" class="control">
        <ValueControl :label="`${port.label} of ${card.name ?? object?.name ?? card.object}`" :value-type="port.input!.valueType" :model-value="written ?? value" :disabled="!canAsk" @update:model-value="set" @keydown.enter="written !== undefined && send(written)" />
        <button v-if="written !== undefined" type="button" @click="send(written)">Set</button>
      </span>
      <FollowedValue v-else-if="isFollowed" :object="card.object" :port="port" />
      <span v-else class="value" :title="state?.ts === undefined ? undefined : `Measured ${momentText(state.ts)}`"><span v-if="colour" class="swatch" :style="{ background: colour }" aria-hidden="true" />{{ valueText(value, port.output?.valueType) || "–" }}</span>
    </template>
    <p v-if="problem" role="alert">{{ problem }}</p>
  </div>
</template>

<style scoped>
.port {
  --f1-switch-text: none;
  --f1-slider-columns: minmax(0, 1fr) minmax(3.2rem, auto);
  align-items: center;
  column-gap: calc(var(--f1-step) * 2.5);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  min-height: var(--f1-control);
  /* The menu of a colour opens below it. */
  position: relative;
}

.in-heading {
  --f1-slider-columns: minmax(0, 1fr);
  --f1-slider-number: none;
}

/* Two fields below each other do not touch. */
.port + .port {
  margin-top: var(--f1-step);
}

.label {
  flex: 0 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.control {
  align-items: center;
  display: flex;
  flex: 0 1 auto;
  gap: calc(var(--f1-step) * 1.5);
  justify-content: flex-end;
  max-width: 100%;
  min-width: 0;
}

/* It needs all the width there is, so its name is above it. */
.slider .label {
  flex-basis: 100%;
  line-height: 1.2;
}

.slider .control {
  flex-basis: 100%;
}

.value {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  margin-left: auto;
  overflow-wrap: anywhere;
  text-align: right;
}

.swatch {
  border: 1px solid var(--f1-border);
  border-radius: calc(var(--f1-radius) / 2);
  display: inline-block;
  height: 1em;
  margin-right: calc(var(--f1-step) * 1.5);
  vertical-align: -0.15em;
  width: 1.3em;
}

.video {
  aspect-ratio: 16 / 9;
  flex: 1 1 100%;
  min-width: 0;
}

.call {
  flex: 1;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

p {
  color: var(--f1-bad);
  flex-basis: 100%;
  font-size: var(--f1-text-small);
  margin: 0;
}
</style>

<script setup lang="ts">
/** What can be changed about the selected card: its name, which parts or which value it shows, and its look when a plugin has made one. */
import { computed, ref, watch } from "vue";
import { ChoiceControl, genericLook } from "@f1/sdk/vue";
import { longestName, type Card, type ObjectCard, type ValueCard } from "../types/layout.ts";
import type { PartsOfCard } from "./card-parts.ts";
import type { CardChange } from "./edit-layout.ts";
import { canBeGauge, usualLimits } from "./gauge.ts";
import PartsChooser from "./PartsChooser.vue";
import { useCardLooks } from "./use-card-looks.ts";
import { useObject } from "./use-object.ts";

const { card, about, parts } = defineProps<{ card: Card & (ObjectCard | ValueCard); /** What it is and where it belongs, in words. */ about: string; /** What the card has, which it says itself. */ parts?: PartsOfCard; /** It has a height that all of it can be seen with. */ canBeFitted: boolean }>();
const emit = defineEmits<{ change: [change: CardChange]; remove: []; fit: [] }>();
const { object, ports, isGone, valueOf } = useObject(card.object);
const looksOf = useCardLooks();

const usualName = computed(() => object.value?.name ?? card.object);
const looks = computed(() => (card.type === "object" && object.value ? looksOf(object.value) : []));
const lookChoices = computed(() => [...looks.value.map(({ key, label }) => ({ value: key, name: label })), { value: genericLook, name: "Generic" }]);
const look = computed(() => (card.type === "object" && lookChoices.value.some(({ value }) => value === card.look) ? card.look : lookChoices.value[0]!.value));

const outputs = computed(() => ports.value.filter(({ output }) => output !== undefined).map(({ name, label }) => ({ value: name, name: label })));
/** How a value is shown. */
const shapes = computed(() => {
  const isNumber = card.type === "value" && canBeGauge(ports.value.find(({ name }) => name === card.output)?.output?.valueType);
  return [{ value: "graph", name: "With its last day" }, { value: "plain", name: "Only the value" }, ...(isNumber || gauge.value ? [{ value: "gauge", name: "A gauge" }] : [])];
});
const gauge = computed(() => (card.type === "value" ? card.gauge : undefined));
const shape = computed(() => (gauge.value ? "gauge" : card.type === "value" && card.hidesGraph ? "plain" : "graph"));
function chooseShape(wanted: string) {
  if (card.type !== "value") return;
  const { valueType } = ports.value.find(({ name }) => name === card.output)?.output ?? {};
  emit("change", { hidesGraph: wanted === "plain" ? true : undefined, gauge: wanted === "gauge" ? usualLimits(valueType, valueOf(card.output)) : undefined });
}
/** What is written in the fields of the gauge, which can be wrong until both have been changed. */
const written = ref<{ min: string; max: string }>();
const limitsProblem = computed(() => (written.value && readLimits(written.value) === undefined ? "The highest value must be above the lowest" : ""));
function readLimits({ min, max }: { min: string; max: string }) {
  const limits = { min: Number(min), max: Number(max) };
  return min !== "" && max !== "" && limits.min < limits.max ? limits : undefined;
}
function writeLimit(which: "min" | "max", event: Event) {
  const now = written.value ?? { min: String(gauge.value!.min), max: String(gauge.value!.max) };
  written.value = { ...now, [which]: (event.target as HTMLInputElement).value };
  const limits = readLimits(written.value);
  if (limits) emit("change", { gauge: limits });
}
watch(shape, () => (written.value = undefined));

const nameFrom = (event: Event) => (event.target as HTMLInputElement).value.trim() || undefined;
</script>

<template>
  <div class="details">
    <p class="about">{{ about }}</p>
    <label class="field">Name <input type="text" :maxlength="longestName" :value="card.name ?? ''" :placeholder="usualName" @input="(event) => emit('change', { name: nameFrom(event) })" /></label>
    <p v-if="isGone">There is no such object any more.</p>
    <label v-if="looks.length > 0" class="field">Look <ChoiceControl label="Look" :choices="lookChoices" :model-value="look" @update:model-value="(value) => emit('change', { look: value, ports: undefined, hides: undefined })" /></label>
    <PartsChooser v-if="card.type === 'object' && parts" :chosen="card" :parts="parts" @change="({ ports, hides }) => emit('change', { ports, hides })" />
    <template v-if="card.type === 'value'">
      <label class="field">Value <ChoiceControl label="Value" :choices="outputs" :model-value="card.output" @update:model-value="(output) => emit('change', { output, gauge: undefined })" /></label>
      <label class="field">Shown as <ChoiceControl label="Shown as" :choices="shapes" :model-value="shape" @update:model-value="chooseShape" /></label>
      <div v-if="gauge" class="limits">
        <label class="field">From <input type="number" step="any" :value="written?.min ?? gauge.min" @input="(event) => writeLimit('min', event)" /></label>
        <label class="field">To <input type="number" step="any" :value="written?.max ?? gauge.max" @input="(event) => writeLimit('max', event)" /></label>
      </div>
      <p v-if="limitsProblem" role="alert">{{ limitsProblem }}</p>
    </template>
    <button v-if="canBeFitted" type="button" class="fit" title="Makes the card as high as what is on it" @click="emit('fit')">Fit to its content</button>
    <button type="button" class="danger" @click="emit('remove')">Remove the card</button>
  </div>
</template>

<style scoped>
.details {
  display: grid;
  gap: calc(var(--f1-step) * 3.5);
  grid-template-columns: minmax(0, 1fr);
}

.field {
  display: grid;
  gap: var(--f1-step);
}

.limits {
  display: grid;
  gap: calc(var(--f1-step) * 2.5);
  grid-template-columns: 1fr 1fr;
}

.limits input {
  box-sizing: border-box;
  min-width: 0;
  width: 100%;
}

p {
  color: var(--f1-warning);
  margin: 0;
}

.about {
  color: var(--f1-quiet);
  overflow-wrap: anywhere;
}

.fit,
.danger {
  justify-self: start;
}
</style>

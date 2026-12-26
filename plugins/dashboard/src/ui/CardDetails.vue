<script setup lang="ts">
/** What can be changed about the selected card: its name, which ports or which value it shows, and its look when a plugin has made one. */
import { computed } from "vue";
import { CardTemplate } from "@f1/dashboard-sdk";
import { ChoiceControl, genericLook, looksFor, SwitchControl, useFills } from "@f1/sdk/vue";
import { longestName, type Card, type ObjectCard, type ValueCard } from "../types/layout.ts";
import type { CardChange } from "./edit-layout.ts";
import { shownPorts } from "./ports.ts";
import { useObject } from "./use-object.ts";

const { card } = defineProps<{ card: Card & (ObjectCard | ValueCard) }>();
const emit = defineEmits<{ change: [change: CardChange]; remove: [] }>();
const { object, ports, isGone } = useObject(card.object);
const fills = useFills(CardTemplate);

const usualName = computed(() => object.value?.name ?? card.object);
const looks = computed(() => (card.kind === "object" && object.value ? looksFor(object.value.type, object.value.owner, fills.value) : []));
const lookChoices = computed(() => [...looks.value.map(({ key, label }) => ({ value: key, name: label })), { value: genericLook, name: "Generic" }]);
const look = computed(() => (card.kind === "object" && lookChoices.value.some(({ value }) => value === card.look) ? card.look : lookChoices.value[0]!.value));
/** A look of a plugin decides itself what it shows. */
const hasPorts = computed(() => card.kind === "object" && look.value === genericLook);

const chosen = computed(() => (card.kind === "object" ? shownPorts(ports.value, card.ports, object.value).map(({ name }) => name) : []));
function choose(name: string, isShown: boolean) {
  const wanted = new Set(isShown ? [...chosen.value, name] : chosen.value.filter((each) => each !== name));
  emit("change", { ports: ports.value.map((port) => port.name).filter((each) => wanted.has(each)) });
}
const outputs = computed(() => ports.value.filter(({ output }) => output !== undefined).map(({ name, label }) => ({ value: name, name: label })));
const nameFrom = (event: Event) => (event.target as HTMLInputElement).value.trim() || undefined;
</script>

<template>
  <div class="details">
    <label class="field">Name <input type="text" :maxlength="longestName" :value="card.name ?? ''" :placeholder="usualName" @input="(event) => emit('change', { name: nameFrom(event) })" /></label>
    <p v-if="isGone">There is no such object any more.</p>
    <label v-if="looks.length > 0" class="field">Look <ChoiceControl label="Look" :choices="lookChoices" :model-value="look" @update:model-value="(value) => emit('change', { look: value })" /></label>
    <fieldset v-if="hasPorts && ports.length > 0">
      <legend>Shows</legend>
      <label v-for="port in ports" :key="port.name" :title="port.description"><input type="checkbox" :checked="chosen.includes(port.name)" @change="(event) => choose(port.name, (event.target as HTMLInputElement).checked)" /> {{ port.label }}</label>
      <button v-if="card.kind === 'object' && card.ports !== undefined" type="button" title="Shows those that matter most" @click="emit('change', { ports: undefined })">Choose for me</button>
    </fieldset>
    <template v-if="card.kind === 'value'">
      <label class="field">Value <ChoiceControl label="Value" :choices="outputs" :model-value="card.output" @update:model-value="(output) => emit('change', { output })" /></label>
      <div class="switched"><span>The last day as a graph</span><SwitchControl label="The last day as a graph" :model-value="!card.hidesGraph" @update:model-value="(isOn) => emit('change', { hidesGraph: isOn ? undefined : true })" /></div>
    </template>
    <button type="button" class="danger" @click="emit('remove')">Remove the card</button>
  </div>
</template>

<style scoped>
.details {
  display: grid;
  gap: 0.85rem;
  grid-template-columns: minmax(0, 1fr);
}

.field {
  display: grid;
  gap: 0.25rem;
}

fieldset {
  border: 0;
  margin: 0;
  min-width: 0;
  padding: 0;
}

legend {
  font-weight: 650;
  padding: 0;
}

fieldset label {
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: 0.55rem;
  min-height: 2rem;
  overflow-wrap: anywhere;
}

@media (pointer: coarse) {
  fieldset label {
    min-height: var(--f1-control);
  }
}

.switched {
  --f1-switch-text: none;
  align-items: center;
  display: flex;
  justify-content: space-between;
}

p {
  color: var(--f1-warning);
  margin: 0;
}

.danger {
  justify-self: start;
}
</style>

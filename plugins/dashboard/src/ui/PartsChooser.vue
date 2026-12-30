<script setup lang="ts">
/** Which parts of a look are shown: the heading, the body and each port. It is for one card, or for all the cards in a group at once. */
import { computed } from "vue";
import { cardParts, type CardPart, type ObjectCard } from "../types/layout.ts";
import type { PartsOfCard } from "./card-parts.ts";

type Chosen = Pick<ObjectCard, "ports" | "hides">;
const { chosen, parts, isForAll = false } = defineProps<{ chosen: Chosen; /** It is for all the cards in a group. */ isForAll?: boolean; /** What there is to choose, which the cards say themselves. */ parts: PartsOfCard }>();
const emit = defineEmits<{ change: [change: Chosen] }>();

const partNames: Readonly<Record<CardPart, string>> = { heading: "Heading", ports: "Ports", body: "Body" };
const hidden = computed(() => chosen.hides ?? []);
function showPart(part: CardPart, isShown: boolean) {
  const hides = cardParts.filter((each) => (each === part ? !isShown : hidden.value.includes(each)));
  emit("change", { ...chosen, hides: hides.length > 0 ? hides : undefined });
}
function choose(name: string, isShown: boolean) {
  const wanted = new Set(isShown ? [...parts.shown, name] : parts.shown.filter((each) => each !== name));
  emit("change", { ...chosen, ports: parts.ports.map((port) => port.name).filter((each) => wanted.has(each)) });
}
const hasChosen = computed(() => chosen.ports !== undefined || chosen.hides !== undefined);
const isChecked = (event: Event) => (event.target as HTMLInputElement).checked;
</script>

<template>
  <p v-if="parts.isWhole">This look fills the whole card, so it has no parts to choose.</p>
  <fieldset v-else-if="parts.parts.length + parts.ports.length > 0">
    <legend>{{ isForAll ? "Every card shows" : "Shows" }}</legend>
    <p v-if="isForAll" class="hint">A choice is for all the cards in the group. A number, such as “2 of 7”, says how many have it.</p>
    <label v-for="part in parts.parts" :key="part"><input type="checkbox" :checked="!hidden.includes(part)" @change="(event) => showPart(part, isChecked(event))" /> {{ partNames[part] }}</label>
    <div v-if="parts.ports.length > 0" role="group" aria-label="Ports" class="ports">
      <label v-for="port in parts.ports" :key="port.name" :title="port.description"><input type="checkbox" :checked="parts.shown.includes(port.name)" @change="(event) => choose(port.name, isChecked(event))" /><span>{{ port.label }}<small v-if="port.note">{{ port.note }}</small></span></label>
    </div>
    <button v-if="hasChosen" type="button" title="Shows what the look begins with" @click="emit('change', { ports: undefined, hides: undefined })">As from the start</button>
  </fieldset>
</template>

<style scoped>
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

label {
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  min-height: 2rem;
  overflow-wrap: anywhere;
}

@media (pointer: coarse) {
  label {
    min-height: var(--f1-control);
  }
}

/* The ports are apart from the other parts. */
label + .ports {
  border-top: 1px solid var(--f1-line);
  margin-top: calc(var(--f1-step) * 1.5);
  padding-top: calc(var(--f1-step) * 1.5);
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  margin-left: calc(var(--f1-step) * 2);
}

.hint {
  font-size: var(--f1-text-normal);
}

p {
  color: var(--f1-quiet);
  margin: 0;
}
</style>

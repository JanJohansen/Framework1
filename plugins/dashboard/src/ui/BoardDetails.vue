<script setup lang="ts">
/** What can be changed about the dashboard itself, which is shown while no card is selected. */
import { ChoiceControl } from "@f1/sdk/vue";
import { computed } from "vue";
import { formatOf, formatsOf, isUpright, proportionOf, turned, type Screen } from "../types/format.ts";
import type { Layout } from "../types/layout.ts";
import { changeFormat } from "./edit-layout.ts";

const { layout } = defineProps<{ layout: Layout }>();
const emit = defineEmits<{ change: [layout: Layout] }>();
const screens = [
  { value: "phone", name: "A phone" },
  { value: "tablet", name: "A tablet" },
  { value: "computer", name: "A computer" },
];
const directions = [
  { value: "lying", name: "Lying" },
  { value: "upright", name: "Upright" },
];

const format = computed(() => formatOf(layout));
const isUp = computed(() => isUpright(format.value));
/** Those in the direction that is chosen, called what they are when they are lying. */
const formats = computed(() => formatsOf(layout.screen).filter((each) => isUpright(each) === isUp.value).map((each) => ({ value: each.name, name: proportionOf(each) })));
const choose = (screen: Screen, name?: string) => emit("change", changeFormat(layout, screen, name));
function turn(direction: unknown) {
  if ((direction === "upright") !== isUp.value) choose(layout.screen, turned(layout.screen, format.value).name);
}
</script>

<template>
  <div class="details">
    <label>Made for <ChoiceControl label="Made for" :choices="screens" :model-value="layout.screen" @update:model-value="(screen) => choose(screen as Screen)" /></label>
    <label>Format <ChoiceControl label="Format" :choices="formats" :model-value="format.name" @update:model-value="(name) => choose(layout.screen, name as string)" /></label>
    <label>Direction <ChoiceControl label="Direction" :choices="directions" :model-value="isUp ? 'upright' : 'lying'" @update:model-value="turn" /></label>
    <p>The dashboard fills the width of any screen, and looks the same on all that have this format. On a much smaller one, such as a phone, the cards are placed again by themselves.</p>
    <p>The line shows where the screen ends when the dashboard fills it. What is below is reached by scrolling.</p>
    <p>Choose something in the list at the left to add it. Drag a card to move it, and its corner to change its size. Select it to change what it shows.</p>
  </div>
</template>

<style scoped>
.details {
  display: grid;
  gap: calc(var(--f1-step) * 3);
}

label {
  display: grid;
  gap: var(--f1-step);
}

p {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  margin: 0;
}
</style>

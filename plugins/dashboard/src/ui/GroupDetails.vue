<script setup lang="ts">
/** What can be changed about a group: what it finds, what is left out of it, and what is the same for everything that it shows. */
import { computed } from "vue";
import { inWords, tagValues } from "@f1/sdk";
import { ChoiceControl, genericLook } from "@f1/sdk/vue";
import { leastSize } from "../types/grid.ts";
import { longestName, mostSteps, type GroupCard, type GroupEach } from "../types/layout.ts";
import type { PartsOfCard } from "./card-parts.ts";
import type { CardChange } from "./edit-layout.ts";
import { fitting } from "./group.ts";
import HeadingValues from "./HeadingValues.vue";
import ObjectFilters from "./ObjectFilters.vue";
import PartsChooser from "./PartsChooser.vue";
import { useCardLooks } from "./use-card-looks.ts";
import type { ObjectList } from "./use-object-list.ts";

const { card, objects } = defineProps<{ card: GroupCard; objects: ObjectList; /** What it is called without a name of its own. */ usualName: string; /** What any of its cards has. */ parts?: PartsOfCard }>();
const emit = defineEmits<{ change: [change: CardChange]; remove: [] }>();

const found = computed(() => fitting(card.find, objects.listed.value, objects.all.value));
const leftOut = computed(() => new Set(card.leavesOut));
const looksOf = useCardLooks();
const hasLooks = computed(() => found.value.some((object) => looksOf(object).length > 0));

/** The tags that can divide it. The one that does is there also when nothing has it any more. */
const headings = computed(() => {
  const tags = objects.tagFilters.value.map(({ tag, title }) => ({ value: tag, name: title }));
  const gone = card.headings !== undefined && !tags.some(({ value }) => value === card.headings) ? [{ value: card.headings, name: inWords(card.headings) }] : [];
  return [{ value: "", name: "None" }, ...tags, ...gone];
});

function show(id: string, isShown: boolean) {
  const left = isShown ? [...leftOut.value].filter((each) => each !== id) : [...leftOut.value, id];
  emit("change", { leavesOut: left.length > 0 ? left : undefined });
}
function changeEach(change: Partial<GroupEach>) {
  emit("change", { each: Object.fromEntries(Object.entries({ ...card.each, ...change }).filter(([, value]) => value !== undefined)) });
}
/** What is not a possible size is ignored while it is typed, and the field gets the real one back when one leaves it. */
function resize(side: "width" | "height", event: Event) {
  const size = (event.target as HTMLInputElement).valueAsNumber;
  if (Number.isSafeInteger(size) && size >= leastSize && size <= mostSteps) changeEach({ [side]: size });
}
const restore = (side: "width" | "height", event: Event) => ((event.target as HTMLInputElement).value = String(card.each[side]));
const isChecked = (event: Event) => (event.target as HTMLInputElement).checked;
const nameFrom = (event: Event) => (event.target as HTMLInputElement).value.trim() || undefined;
</script>

<template>
  <div class="details">
    <fieldset>
      <legend>Finds</legend>
      <div class="filters"><ObjectFilters :objects="objects" :among="objects.listed.value" :model-value="card.find" @update:model-value="(find) => emit('change', { find })" /></div>
    </fieldset>
    <fieldset v-if="found.length > 0" class="found">
      <legend>Found, {{ found.length }}</legend>
      <div class="list">
        <label v-for="object in found" :key="object.id" class="check"><input type="checkbox" :checked="!leftOut.has(object.id)" @change="(event) => show(object.id, isChecked(event))" /><span>{{ objects.nameOf(object.id) }}<small v-if="tagValues(object, objects.app.groupBy).length > 0">{{ tagValues(object, objects.app.groupBy).join(", ") }}</small></span></label>
      </div>
    </fieldset>
    <label class="field">Name <input type="text" :maxlength="longestName" :value="card.name ?? ''" :placeholder="usualName" @input="(event) => emit('change', { name: nameFrom(event) })" /></label>
    <div>
      <label class="check"><input type="checkbox" :checked="!card.hidesName" @change="(event) => emit('change', { hidesName: isChecked(event) ? undefined : true })" /> Shows its name</label>
    </div>
    <HeadingValues v-if="!card.hidesName" :values="card.values ?? []" :objects="objects" :find="card.find" @change="(values) => emit('change', { values })" />
    <div v-if="headings.length > 1" class="field">Headings <ChoiceControl label="Headings" :choices="headings" :model-value="card.headings ?? ''" @update:model-value="(tag) => emit('change', { headings: tag || undefined })" /></div>
    <fieldset>
      <legend>Each card</legend>
      <div class="size">
        <label class="field">Width <input type="number" :min="leastSize" :max="mostSteps" :value="card.each.width" @input="(event) => resize('width', event)" @blur="(event) => restore('width', event)" /></label>
        <label class="field">Height <input type="number" :min="leastSize" :max="mostSteps" :value="card.each.height" @input="(event) => resize('height', event)" @blur="(event) => restore('height', event)" /></label>
      </div>
      <p>In the steps of the grid. Four steps are from one line to the next.</p>
      <label v-if="hasLooks || card.each.look" class="check"><input type="checkbox" :checked="card.each.look === genericLook" @change="(event) => changeEach({ look: isChecked(event) ? genericLook : undefined, ports: undefined, hides: undefined })" /> The generic look for all</label>
    </fieldset>
    <PartsChooser v-if="parts" is-for-all :chosen="card.each" :parts="parts" @change="({ ports, hides }) => changeEach({ ports, hides })" />
    <button type="button" class="danger" @click="emit('remove')">Remove the group</button>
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

fieldset {
  border: 0;
  margin: 0;
  min-width: 0;
  padding: 0;
}

legend {
  font-weight: 650;
  padding: 0 0 calc(var(--f1-step) * 1.5);
}

.filters {
  display: grid;
  gap: calc(var(--f1-step) * 2);
}

.check {
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  min-height: 2rem;
  overflow-wrap: anywhere;
}

@media (pointer: coarse) {
  .check {
    min-height: var(--f1-control);
  }
}

/* A long list does not push the rest out of sight. */
.list {
  max-height: 14rem;
  overflow: auto;
  scrollbar-width: thin;
}

.size {
  display: grid;
  gap: calc(var(--f1-step) * 2.5);
  grid-template-columns: 1fr 1fr;
}

.size input {
  box-sizing: border-box;
  min-width: 0;
  width: 100%;
}

p,
small {
  color: var(--f1-quiet);
}

p {
  font-size: var(--f1-text-normal);
  margin: calc(var(--f1-step) * 1.5) 0 0;
}

small {
  display: block;
  font-size: var(--f1-text-small);
}

.danger {
  justify-self: start;
}
</style>

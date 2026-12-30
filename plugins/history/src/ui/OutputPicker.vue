<script setup lang="ts">
/** The list at the left of the browser: every object that there is history of, and inside each the outputs that can be shown. */
import { computed, reactive, ref, watch } from "vue";
import { appFrom, tagFilters, tagValues, type ValueGroup } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { mostShown, textOfOutput, type OutputPlace } from "./address.ts";
import { hasTags, valueGroupsIn, matches, ofValueGroup, type HistoryObject } from "./overview.ts";
import type { Descriptions } from "./use-descriptions.ts";

const { objects, shown, descriptions } = defineProps<{ objects: readonly HistoryObject[]; isLoaded: boolean; shown: readonly OutputPlace[]; descriptions: Descriptions }>();
const emit = defineEmits<{ toggle: [output: OutputPlace] }>();

/** Drawing thousands for each letter that is typed would be slow. */
const drawnAtOnce = 200;

const app = appFrom(useF1());
const search = ref("");
/** The value that is chosen for each tag, such as "Kitchen" for `room`. */
const tags = ref<Record<string, string>>({});
const valueGroup = ref<ValueGroup | "">("");
// What is recorded from now on has no entries at first, and can be chosen anyway.
const withHistory = computed(() => ofValueGroup(objects, ""));
const filters = computed(() => tagFilters(withHistory.value, { first: app.groupBy, all: objects }));
function choose(tag: string, value: string) {
  const { [tag]: _before, ...others } = tags.value;
  tags.value = value === "" ? others : { ...others, [tag]: value };
}
const valueGroups = computed(() => valueGroupsIn(objects));
const found = computed(() => ofValueGroup(objects, valueGroup.value).filter((object) => hasTags(object, tags.value) && matches(object, search.value)));

const opened = reactive(new Set<string>());
const isOpen = (id: string) => opened.has(id) || found.value.length === 1;
watch(
  () => found.value.filter(({ id }) => isOpen(id)).map(({ id }) => id),
  (ids) => ids.forEach(descriptions.ask),
  { immediate: true },
);
const chosen = computed(() => new Set(shown.map(textOfOutput)));
const chosenIn = (id: string) => shown.filter(({ object }) => object === id).length;
</script>

<template>
  <div class="picker">
    <input v-model="search" type="search" aria-label="Search what has been recorded" placeholder="Search" />
    <select v-for="{ tag, title, values } in filters" :key="tag" :value="tags[tag] ?? ''" :aria-label="title" @change="choose(tag, ($event.target as HTMLSelectElement).value)">
      <option value="">{{ title }}: all</option>
      <option v-for="value in values" :key="value">{{ value }}</option>
    </select>
    <select v-if="valueGroups.length > 0" v-model="valueGroup" aria-label="Type of value">
      <option value="">All types</option>
      <option v-for="{ value, name } in valueGroups" :key="value" :value="value">{{ name }}</option>
    </select>
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="withHistory.length === 0">Nothing is recorded yet. An administrator chooses it under “Recording”.</p>
    <p v-else-if="found.length === 0">Nothing matches.</p>
    <p v-if="shown.length >= mostShown">{{ mostShown }} can be shown at a time. Remove one to choose another.</p>
    <ul>
      <li v-for="{ id, name, tags: given, isGone, outputs } in found.slice(0, drawnAtOnce)" :key="id">
        <button type="button" class="quiet object" :aria-expanded="isOpen(id)" @click="opened.has(id) ? opened.delete(id) : opened.add(id)">
          <span class="arrow" aria-hidden="true">{{ isOpen(id) ? "▾" : "▸" }}</span>
          <span class="name">{{ name }}<small v-if="isGone || tagValues({ tags: given }, app.groupBy).length > 0">{{ isGone ? "Is gone" : tagValues({ tags: given }, app.groupBy).join(", ") }}</small></span>
          <span v-if="chosenIn(id) > 0" class="count" :aria-label="`${chosenIn(id)} shown`">{{ chosenIn(id) }}</span>
        </button>
        <div v-if="isOpen(id)" class="choices">
          <label v-for="{ output } in outputs" :key="output">
            <input type="checkbox" :checked="chosen.has(textOfOutput({ object: id, output }))" :disabled="shown.length >= mostShown && !chosen.has(textOfOutput({ object: id, output }))" @change="emit('toggle', { object: id, output })" />
            {{ descriptions.factsOf(id, output).label }}
          </label>
        </div>
      </li>
    </ul>
    <p v-if="found.length > drawnAtOnce">{{ drawnAtOnce }} of {{ found.length }} are listed. Search to find the others.</p>
  </div>
</template>

<style scoped>
.picker {
  display: grid;
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr);
}

p {
  color: var(--f1-quiet);
  margin: 0;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.object {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  padding: var(--f1-step) calc(var(--f1-step) * 1.5);
  text-align: left;
  width: 100%;
}

.arrow {
  color: var(--f1-quiet);
  flex: none;
  width: 0.8rem;
}

.name {
  display: grid;
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

.count {
  background: var(--f1-selected);
  border-radius: 100vmax;
  font-size: var(--f1-text-small);
  min-width: 1.3rem;
  text-align: center;
}

.choices {
  padding-left: calc(var(--f1-step) * 6.5);
}

label {
  align-items: center;
  border-radius: calc(var(--f1-radius) / 2);
  cursor: pointer;
  display: flex;
  gap: calc(var(--f1-step) * 2);
  min-height: var(--f1-control);
  overflow-wrap: anywhere;
}

label:hover {
  background: var(--f1-raised);
}
</style>

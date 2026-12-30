<script setup lang="ts">
/** The objects with what is recorded of each and how much room it takes, where an administrator chooses. The search, the filters and the object that is open are in the web address. */
import { computed, ref, watch } from "vue";
import { appFrom, sizeText, tagValues, typeNamesFrom } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import type { Order, OutputPlace, RecordingPlace, Which } from "./address.ts";
import ObjectRecording from "./ObjectRecording.vue";
import { choicesIn, listedFor, roomOf, type HistoryObject } from "./overview.ts";
import type { Descriptions } from "./use-descriptions.ts";
import { usePolicies } from "./use-home.ts";

const { place, objects } = defineProps<{ place: RecordingPlace; objects: readonly HistoryObject[]; isLoaded: boolean; canChange: boolean; descriptions: Descriptions }>();
const emit = defineEmits<{ change: [place: RecordingPlace]; browse: [output: OutputPlace] }>();

/** Drawing thousands for each letter that is typed would be slow. */
const pageSize = 100;

const f1 = useF1();
const app = appFrom(f1);
const typeNames = typeNamesFrom(f1);
const policies = usePolicies();

const found = computed(() => listedFor(objects, place));
const choices = computed(() => choicesIn(objects, typeNames, app.groupBy));
const limit = ref(pageSize);
watch(() => [place.search, place.tags, place.type, place.which, place.order], () => (limit.value = pageSize));
/** The object that is open is always there, also when it does not fit the filters any more, such as when one has just stopped recording it. */
const listed = computed(() => {
  const first = found.value.slice(0, limit.value);
  const open = place.open === undefined || first.some(({ id }) => id === place.open) ? undefined : objects.find(({ id }) => id === place.open);
  return open ? [open, ...first] : first;
});

const set = (changes: Partial<RecordingPlace>) => emit("change", { ...place, ...changes });
function chooseTag(tag: string, value: string) {
  const { [tag]: _before, ...others } = place.tags;
  set({ tags: value === "" ? others : { ...others, [tag]: value } });
}
const valueOf = (event: Event) => (event.target as HTMLSelectElement).value;
const toggle = (id: string) => set({ open: place.open === id ? undefined : id });
const inTheEnd = (object: HistoryObject) => {
  const { recorded, expectedBytes, unknown } = roomOf(object.outputs);
  return recorded > 0 && unknown === recorded ? "not known yet" : `${unknown > 0 ? "over " : ""}${sizeText(expectedBytes)}`;
};
</script>

<template>
  <div class="recording">
    <p v-if="!isLoaded">Loading …</p>
    <template v-else>
      <section class="card" aria-label="Objects">
        <h2 class="card-heading">Objects</h2>
        <div class="filters">
          <input type="search" aria-label="Find an object" placeholder="Search" :value="place.search" @input="set({ search: valueOf($event) })" />
          <select aria-label="Which" :value="place.which" @change="set({ which: valueOf($event) as Which })">
            <option value="recorded">Recorded</option>
            <option value="not">Not recorded</option>
            <option value="gone">Gone, with history left</option>
            <option value="all">All</option>
          </select>
          <select v-for="{ tag, title, values } in choices.tags" :key="tag" :aria-label="title" :value="place.tags[tag] ?? ''" @change="chooseTag(tag, valueOf($event))">
            <option value="">{{ title }}: all</option>
            <option v-for="value in values" :key="value">{{ value }}</option>
          </select>
          <select aria-label="Type" :value="place.type" @change="set({ type: valueOf($event) })">
            <option value="">All types</option>
            <option v-for="{ value, name } in choices.types" :key="value" :value="value">{{ name }}</option>
          </select>
          <select aria-label="Order" :value="place.order" @change="set({ order: valueOf($event) as Order })">
            <option value="name">By name</option>
            <option value="now">What takes the most now</option>
            <option value="end">What takes the most in the end</option>
          </select>
        </div>
        <p v-if="listed.length === 0" class="none">No object fits.</p>
        <ul v-else>
          <li v-for="object in listed" :key="object.id" :data-object="object.id">
            <button type="button" class="quiet object" :aria-expanded="place.open === object.id" @click="toggle(object.id)">
              <span aria-hidden="true">{{ place.open === object.id ? "▾" : "▸" }}</span>
              <span class="name">{{ object.name }}<small>{{ object.isGone ? "Is gone" : tagValues(object, app.groupBy).join(", ") }}</small></span>
              <span class="count">{{ roomOf(object.outputs).recorded || "No" }} <small>{{ roomOf(object.outputs).recorded === 1 ? "output" : "outputs" }}</small></span>
              <span class="size">{{ sizeText(roomOf(object.outputs).bytes) }}<small>In the end: {{ inTheEnd(object) }}</small></span>
            </button>
            <ObjectRecording v-if="place.open === object.id" :object="object" :policies="policies" :descriptions="descriptions" :can-change="canChange" @browse="(output) => emit('browse', output)" />
          </li>
        </ul>
        <p v-if="found.length > limit" class="none"><button type="button" @click="limit += pageSize">Show more of the {{ found.length }}</button></p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.recording {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr);
  margin: 0 auto;
  max-width: 68rem;
}

p {
  margin: 0;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.filters input {
  flex: 1 1 12rem;
}

.none {
  color: var(--f1-quiet);
  padding: 0 calc(var(--f1-step) * 4) calc(var(--f1-step) * 3);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  border-top: 1px solid var(--f1-line);
  padding: 0 calc(var(--f1-step) * 1.5);
}

.object {
  align-items: center;
  display: grid;
  gap: var(--f1-step) calc(var(--f1-step) * 4);
  grid-template-columns: 0.8rem minmax(0, 1fr) 6rem 9.5rem;
  min-height: 3rem;
  text-align: left;
  width: 100%;
}

.name,
.size {
  display: grid;
  overflow-wrap: anywhere;
}

.name {
  font-weight: 550;
}

.size,
.count {
  font-variant-numeric: tabular-nums;
  text-align: right;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: normal;
}

@media (max-width: 700px) {
  .filters {
    padding-inline: calc(var(--f1-step) * 2.5);
  }

  .filters input {
    flex-basis: 100%;
  }

  .filters select {
    flex: 1 1 40%;
    min-width: 0;
  }

  .object {
    gap: var(--f1-step) calc(var(--f1-step) * 2);
    grid-template-columns: 0.8rem minmax(0, 1fr) 7.5rem;
  }

  .count {
    display: none;
  }
}
</style>

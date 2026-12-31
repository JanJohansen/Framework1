<script setup lang="ts">
/** The objects with what is recorded of each and how much room it takes, where an administrator chooses. The search, the filters and the object that is open are in the web address. */
import { computed, ref, watch } from "vue";
import { appFrom, sizeText, tagValues, typeNamesFrom } from "@f1/sdk";
import { FilterChips, useF1, type ChosenFilters, type Filter } from "@f1/sdk/vue";
import type { Order, OutputPlace, RecordingPlace, Which } from "./address.ts";
import ObjectRecording from "./ObjectRecording.vue";
import { choicesIn, chosenOfTags, filtersOfTags, inTheEnd, listedFor, roomOf, tagsFrom, type HistoryObject } from "./overview.ts";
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
const whichChoices: { value: Which; name: string }[] = [
  { value: "recorded", name: "Recorded" },
  { value: "not", name: "Not recorded" },
  { value: "gone", name: "Gone, with history left" },
  { value: "all", name: "All" },
];
const filters = computed((): Filter[] => {
  const { tags, types } = choicesIn(objects, typeNames, app.groupBy);
  const ofTags = filtersOfTags(tags);
  // The first tag is the one that the app groups by, if it has one.
  const first = app.groupBy === undefined ? 0 : 1;
  return [...ofTags.slice(0, first), { key: "type", title: "Type", values: types }, { key: "which", title: "Which", values: whichChoices, usual: "recorded" }, ...ofTags.slice(first)];
});
const chosen = computed((): ChosenFilters => ({ ...chosenOfTags(place.tags), ...(place.type !== "" && { type: [place.type] }), ...(place.which !== "recorded" && { which: [place.which] }) }));
const choose = (now: ChosenFilters) => set({ tags: tagsFrom(now), type: now.type?.[0] ?? "", which: (now.which?.[0] ?? "recorded") as Which });

/** What everything takes together, whatever is listed. */
const whole = computed(() => roomOf(objects.flatMap(({ outputs }) => outputs)));
const limit = ref(pageSize);
watch(() => [place.search, place.tags, place.type, place.which, place.order], () => (limit.value = pageSize));
/** The object that is open is always there, also when it does not fit the filters any more, such as when one has just stopped recording it. */
const listed = computed(() => {
  const first = found.value.slice(0, limit.value);
  const open = place.open === undefined || first.some(({ id }) => id === place.open) ? undefined : objects.find(({ id }) => id === place.open);
  return open ? [open, ...first] : first;
});

const set = (changes: Partial<RecordingPlace>) => emit("change", { ...place, ...changes });
const valueOf = (event: Event) => (event.target as HTMLSelectElement).value;
const toggle = (id: string) => set({ open: place.open === id ? undefined : id });
</script>

<template>
  <div class="recording">
    <p v-if="!isLoaded">Loading …</p>
    <template v-else>
      <section class="card" aria-label="Objects">
        <h2 class="card-heading">Objects</h2>
        <div class="filters">
          <input type="search" aria-label="Find an object" placeholder="Search" :value="place.search" @input="set({ search: valueOf($event) })" />
          <select aria-label="Order" :value="place.order" @change="set({ order: valueOf($event) as Order })">
            <option value="name">By name</option>
            <option value="now">What takes the most now</option>
            <option value="end">What takes the most in the end</option>
          </select>
          <FilterChips class="chips" :filters="filters" :chosen="chosen" @update:chosen="choose" />
        </div>
        <p class="whole">Everything takes {{ sizeText(whole.bytes) }} now<template v-if="inTheEnd(whole)">, and {{ inTheEnd(whole) }} in the end</template>.</p>
        <p v-if="listed.length === 0" class="none">No object fits.</p>
        <ul v-else>
          <li v-for="object in listed" :key="object.id" :data-object="object.id">
            <button type="button" class="quiet object" :aria-expanded="place.open === object.id" @click="toggle(object.id)">
              <span aria-hidden="true">{{ place.open === object.id ? "▾" : "▸" }}</span>
              <span class="name">{{ object.name }}<small>{{ object.isGone ? "Is gone" : tagValues(object, app.groupBy).join(", ") }}</small></span>
              <span class="count">{{ roomOf(object.outputs).recorded || "No" }} <small>{{ roomOf(object.outputs).recorded === 1 ? "output" : "outputs" }}</small></span>
              <span class="size">{{ sizeText(roomOf(object.outputs).bytes) }}<small v-if="inTheEnd(roomOf(object.outputs))">In the end: {{ inTheEnd(roomOf(object.outputs)) }}</small></span>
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

/* On a line of its own below the search and the order. */
.chips {
  flex-basis: 100%;
}

.whole {
  color: var(--f1-quiet);
  font-variant-numeric: tabular-nums;
  padding: 0 calc(var(--f1-step) * 4) calc(var(--f1-step) * 3);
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
    flex: 1;
    min-width: 0;
  }

  .whole {
    padding-inline: calc(var(--f1-step) * 2.5);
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

<script setup lang="ts">
/** Where one sees what is recorded and what it costs, and an administrator chooses. The search, the filters and the object that is open are in the web address. */
import { computed, ref, watch } from "vue";
import { sizeText, type LiveObject, type Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import type { Order, OutputPlace, RecordingPlace, Which } from "./address.ts";
import EarlierHistory from "./EarlierHistory.vue";
import ObjectRecording from "./ObjectRecording.vue";
import { choicesIn, listedFor, roomOf, type HistoryObject } from "./overview.ts";
import PolicyList from "./PolicyList.vue";
import TypeList from "./TypeList.vue";
import type { Descriptions } from "./use-descriptions.ts";
import { usePolicies } from "./use-home.ts";

const { place, objects } = defineProps<{ place: RecordingPlace; objects: readonly HistoryObject[]; isLoaded: boolean; canChange: boolean; descriptions: Descriptions }>();
const emit = defineEmits<{ change: [place: RecordingPlace]; browse: [output: OutputPlace] }>();

/** Drawing thousands for each letter that is typed would be slow. */
const pageSize = 100;

const policies = usePolicies();
const status = useF1().subscribe("f1/history") as Subscription<LiveObject | undefined>;
const errors = computed(() => (status.data?.outputs?.error?.value as string[] | undefined) ?? []);
const outputs = computed(() => objects.flatMap((object) => object.outputs));
const whole = computed(() => roomOf(outputs.value));

const found = computed(() => listedFor(objects, place));
const choices = computed(() => choicesIn(objects));
const limit = ref(pageSize);
watch(() => [place.search, place.room, place.type, place.which, place.order], () => (limit.value = pageSize));
/** The object that is open is always there, also when it does not fit the filters any more, such as when one has just stopped recording it. */
const listed = computed(() => {
  const first = found.value.slice(0, limit.value);
  const open = place.open === undefined || first.some(({ id }) => id === place.open) ? undefined : objects.find(({ id }) => id === place.open);
  return open ? [open, ...first] : first;
});

const set = (changes: Partial<RecordingPlace>) => emit("change", { ...place, ...changes });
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
      <p v-for="error in errors" :key="error" class="error" role="alert">{{ error }}</p>
      <dl class="amounts" aria-label="How much room it takes">
        <div><dt>Recorded</dt><dd>{{ whole.recorded }} <small>outputs</small></dd></div>
        <div><dt>Takes now</dt><dd>{{ sizeText(whole.bytes) }}</dd></div>
        <div><dt>In the end about</dt><dd>{{ sizeText(whole.expectedBytes) }}</dd></div>
      </dl>
      <p class="help">
        “In the end” is when everything has been recorded for as long as its policy keeps it, if it goes on changing as often as until now.
        <template v-if="whole.unknown > 0">For {{ whole.unknown }} of the outputs it is not known yet, since they have no history of an hour.</template>
      </p>
      <section class="card" aria-label="Who decides">
        <h2 class="card-heading">Who decides</h2>
        <dl class="rules">
          <dt>What is recorded</dt>
          <dd>A plugin suggests which of its outputs are worth recording. {{ canChange ? "As an administrator, you" : "An administrator" }} can choose otherwise for a whole type, for an object, or for one output. The most specific choice counts: the output, then the object, then the type, and then what the plugin suggests.</dd>
          <dt>How long it is kept</dt>
          <dd>That follows from the type of value, and cannot be chosen for each. The policies below have the ages.</dd>
        </dl>
      </section>
      <PolicyList :policies="policies" :outputs="outputs" :can-change="canChange" />
      <TypeList :objects="objects" :can-change="canChange" />
      <EarlierHistory :status="status.data" :objects="objects" :descriptions="descriptions" :can-change="canChange" />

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
          <select v-if="choices.rooms.length > 0" aria-label="Room" :value="place.room" @change="set({ room: valueOf($event) })">
            <option value="">All rooms</option>
            <option v-for="room in choices.rooms" :key="room">{{ room }}</option>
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
              <span class="name">{{ object.name }}<small>{{ object.isGone ? "Is gone" : object.rooms.join(", ") }}</small></span>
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
  gap: 1rem;
  grid-template-columns: minmax(0, 1fr);
  margin: 0 auto;
  max-width: 68rem;
}

p,
dl,
dd {
  margin: 0;
}

.error {
  color: var(--f1-bad);
}

.amounts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 2.5rem;
}

dt {
  color: var(--f1-quiet);
  font-size: 0.8rem;
}

.amounts dd {
  font-size: 1.35rem;
  font-weight: 650;
}

.rules {
  display: grid;
  gap: 0.5rem 1.25rem;
  grid-template-columns: max-content minmax(0, 1fr);
  padding: 0.75rem 1rem;
}

.rules dt {
  font-size: inherit;
}

dd small {
  font-size: 0.85rem;
  font-weight: normal;
}

.help {
  color: var(--f1-quiet);
  margin-top: -0.5rem;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
}

.filters input {
  flex: 1 1 12rem;
}

.none {
  color: var(--f1-quiet);
  padding: 0 1rem 0.75rem;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  border-top: 1px solid var(--f1-line);
  padding: 0 0.35rem;
}

.object {
  align-items: center;
  display: grid;
  gap: 0.25rem 1rem;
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
  font-size: 0.75rem;
  font-weight: normal;
}

@media (max-width: 700px) {
  .rules {
    grid-template-columns: minmax(0, 1fr);
  }

  .filters {
    padding-inline: 0.6rem;
  }

  .filters input {
    flex-basis: 100%;
  }

  .filters select {
    flex: 1 1 40%;
    min-width: 0;
  }

  .object {
    gap: 0.25rem 0.5rem;
    grid-template-columns: 0.8rem minmax(0, 1fr) 7.5rem;
  }

  .count {
    display: none;
  }
}
</style>

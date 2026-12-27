<script setup lang="ts">
/** What can be added to a dashboard while it is edited: a heading, an object, or one value of an object, which are listed below it when "Values" is opened. */
import { computed, ref } from "vue";
import { ChoiceControl } from "@f1/sdk/vue";
import type { CardContent, NewLook } from "./edit-layout.ts";
import PickerValues from "./PickerValues.vue";
import { flowsIn, objectsOfFlow, roomsIn, roomsOf, sourcesIn } from "./find-objects.ts";
import { useCardLooks } from "./use-card-looks.ts";
import type { ObjectList } from "./use-object-list.ts";

const { objects } = defineProps<{ objects: ObjectList }>();
const emit = defineEmits<{ /** `look` when a plugin decides how it looks. */ add: [content: CardContent, look?: NewLook] }>();

const search = ref("");
const opened = ref<string>();
const looksOf = useCardLooks();

const all = "";
/** Where something comes from, such as Home Assistant. A new plugin is there by itself. */
const source = ref(all);
const sources = computed(() => sourcesIn(objects.listed.value, objects.all.value));
const sourceNames = computed(() => new Map(sources.value.map(({ value, name }) => [value, name])));
const room = ref(all);
const rooms = computed(() => roomsIn(objects.listed.value));
const flow = ref(all);
const flows = computed(() => flowsIn(objects.all.value));
const inFlow = computed(() => (flow.value === all ? undefined : objectsOfFlow(objects.all.value, flow.value)));
/** What a flow has comes from several places: its own sliders and graphs, and the lamps that they are linked to. */
function chooseFlow(wanted: string) {
  flow.value = wanted;
  if (wanted !== all) source.value = all;
}

const words = computed(() => search.value.toLowerCase().split(/\s+/).filter(Boolean));
const found = computed(() =>
  objects.listed.value
    .filter(({ owner }) => source.value === all || owner === source.value)
    .filter((object) => room.value === all || roomsOf(object).includes(room.value))
    .filter(({ id }) => inFlow.value === undefined || inFlow.value.has(id))
    // Without a room, it says where it comes from, since a name like "Temperature" is not enough.
    .map((object) => ({ id: object.id, name: objects.nameOf(object.id), note: roomsOf(object).join(", ") || sourceNames.value.get(object.owner), look: looksOf(object)[0] }))
    .filter(({ name, note }) => words.value.every((word) => `${name} ${note}`.toLowerCase().includes(word))),
);
</script>

<template>
  <div class="picker">
    <button type="button" @click="emit('add', { kind: 'heading', text: 'Heading' })">Add a heading</button>
    <input v-model="search" type="search" aria-label="Search for something to add" placeholder="Search by name or room" />
    <ChoiceControl label="From" :choices="[{ value: all, name: 'Everything' }, ...sources]" :model-value="source" @update:model-value="(value) => (source = value)" />
    <ChoiceControl v-if="rooms.length > 0" label="Room" :choices="[{ value: all, name: 'All rooms' }, ...rooms.map((name) => ({ value: name, name }))]" :model-value="room" @update:model-value="(value) => (room = value)" />
    <ChoiceControl v-if="flows.length > 0" label="Flow" :choices="[{ value: all, name: 'All flows' }, ...flows.map((id) => ({ value: id, name: objects.nameOf(id) }))]" :model-value="flow" @update:model-value="chooseFlow" />
    <p v-if="!objects.isLoaded.value">Loading …</p>
    <p v-else-if="found.length === 0">{{ words.length > 0 || source !== all || room !== all || flow !== all ? "Nothing here fits the search and the filters." : "There is nothing to add yet." }}</p>
    <ul v-else aria-label="What can be added">
      <li v-for="{ id, name, note, look } in found" :key="id">
        <div class="row">
          <button type="button" class="quiet name" :title="`Adds ${name}`" @click="emit('add', { kind: 'object', object: id }, look)">
            <span>{{ name }}</span><small v-if="note">{{ note }}</small>
          </button>
          <button v-if="!look || look.isOfNode" type="button" class="quiet more" :aria-expanded="opened === id" :aria-label="`Values of ${name}`" title="Its values, which can be added one by one" @click="opened = opened === id ? undefined : id">
            Values <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
          </button>
        </div>
        <PickerValues v-if="opened === id" :object="id" @add="(output) => emit('add', { kind: 'value', object: id, output })" />
      </li>
    </ul>
  </div>
</template>

<style scoped>
.picker {
  display: grid;
  gap: 0.5rem;
  grid-template-columns: minmax(0, 1fr);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.row {
  display: flex;
}

.name {
  display: grid;
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: left;
}

small {
  font-size: 0.75rem;
}

small,
p {
  color: var(--f1-quiet);
}

p {
  margin: 0;
}

.more {
  color: var(--f1-quiet);
  flex: none;
  font-size: 0.8rem;
  padding: 0 0.4rem;
}

.more svg {
  vertical-align: middle;
}

[aria-expanded="true"] svg {
  rotate: 180deg;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 1.8;
}
</style>

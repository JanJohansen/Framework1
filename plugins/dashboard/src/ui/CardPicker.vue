<script setup lang="ts">
/** What can be added to a dashboard while it is edited: a heading, an object, or one value of an object, which are listed below it when "Values" is opened. */
import { computed, ref } from "vue";
import { CardTemplate } from "@f1/dashboard-sdk";
import type { Choice } from "@f1/sdk";
import { ChoiceControl, useFills } from "@f1/sdk/vue";
import type { CardContent } from "./edit-layout.ts";
import PickerValues from "./PickerValues.vue";
import { flowsIn, objectsOfFlow, roomsIn, roomsOf } from "./find-objects.ts";
import type { ObjectList } from "./use-object-list.ts";

const { objects } = defineProps<{ objects: ObjectList }>();
const emit = defineEmits<{ /** `hasLook` when a plugin decides how it looks. */ add: [content: CardContent, hasLook: boolean] }>();

const search = ref("");
const opened = ref<string>();
const fills = useFills(CardTemplate);

/** Devices are what one usually wants. What a plugin has made a look for, such as saved views, has a choice of its own. */
const which = ref("device@1");
const looks = computed(() => new Map(fills.value.map(({ type, title }) => [type, title])));
const choices = computed((): Choice[] => [{ value: "device@1", name: "Devices" }, ...[...looks.value].map(([value, name]) => ({ value, name })), { value: "", name: "Everything" }]);

const all = "";
const room = ref(all);
const rooms = computed(() => roomsIn(objects.listed.value));
const flow = ref(all);
const flows = computed(() => flowsIn(objects.all.value));
const inFlow = computed(() => (flow.value === all ? undefined : objectsOfFlow(objects.all.value, flow.value)));
/** What a flow has is seldom only devices: its sliders, buttons and graphs are wanted too. */
function chooseFlow(wanted: string) {
  flow.value = wanted;
  if (wanted !== all) which.value = "";
}

const words = computed(() => search.value.toLowerCase().split(/\s+/).filter(Boolean));
const found = computed(() =>
  objects.listed.value
    .filter(({ type }) => which.value === "" || type.includes(which.value))
    .filter((object) => room.value === all || roomsOf(object).includes(room.value))
    .filter(({ id }) => inFlow.value === undefined || inFlow.value.has(id))
    .map((object) => ({ id: object.id, name: objects.nameOf(object.id), rooms: roomsOf(object).join(", "), hasLook: object.type.some((name) => looks.value.has(name)) }))
    .filter(({ name, rooms }) => words.value.every((word) => `${name} ${rooms}`.toLowerCase().includes(word))),
);
</script>

<template>
  <div class="picker">
    <button type="button" @click="emit('add', { kind: 'heading', text: 'Heading' }, false)">Add a heading</button>
    <input v-model="search" type="search" aria-label="Search for something to add" placeholder="Search by name or room" />
    <ChoiceControl label="What is listed" :choices="choices" :model-value="which" @update:model-value="(value) => (which = value)" />
    <ChoiceControl v-if="rooms.length > 0" label="Room" :choices="[{ value: all, name: 'All rooms' }, ...rooms.map((name) => ({ value: name, name }))]" :model-value="room" @update:model-value="(value) => (room = value)" />
    <ChoiceControl v-if="flows.length > 0" label="Flow" :choices="[{ value: all, name: 'All flows' }, ...flows.map((id) => ({ value: id, name: objects.nameOf(id) }))]" :model-value="flow" @update:model-value="chooseFlow" />
    <p v-if="!objects.isLoaded.value">Loading …</p>
    <p v-else-if="found.length === 0">{{ words.length > 0 || room !== all || flow !== all ? "Nothing here fits the search and the filters." : "There is nothing of this kind." }}</p>
    <ul v-else aria-label="What can be added">
      <li v-for="{ id, name, rooms, hasLook } in found" :key="id">
        <div class="row">
          <button type="button" class="quiet name" :title="`Adds ${name}`" @click="emit('add', { kind: 'object', object: id }, hasLook)">
            <span>{{ name }}</span><small v-if="rooms">{{ rooms }}</small>
          </button>
          <button v-if="!hasLook || which === ''" type="button" class="quiet more" :aria-expanded="opened === id" :aria-label="`Values of ${name}`" title="Its values, which can be added one by one" @click="opened = opened === id ? undefined : id">
            Values <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
          </button>
        </div>
        <PickerValues v-if="opened === id" :object="id" @add="(output) => emit('add', { kind: 'value', object: id, output }, false)" />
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

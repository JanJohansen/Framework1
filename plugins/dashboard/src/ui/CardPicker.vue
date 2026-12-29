<script setup lang="ts">
/** What can be added to a dashboard while it is edited: a heading, a page link, a group, an object, or one value of an object, which are listed below it when "Values" is opened. */
import { computed, ref } from "vue";
import { inWords, tagValues } from "@f1/sdk";
import type { CardContent, GroupFind } from "../types/layout.ts";
import type { NewLook } from "./edit-layout.ts";
import PickerValues from "./PickerValues.vue";
import { sourceNames } from "./find-objects.ts";
import { filtered } from "./group.ts";
import ObjectFilters from "./ObjectFilters.vue";
import { useCardLooks } from "./use-card-looks.ts";
import type { ObjectList } from "./use-object-list.ts";

const { objects } = defineProps<{ objects: ObjectList }>();
const emit = defineEmits<{ /** `look` when a plugin decides how it looks. */ add: [content: CardContent, look?: NewLook]; /** One that finds what is found here now, without the search. */ addGroup: [find: GroupFind] }>();

const search = ref("");
const opened = ref<string>();
const looksOf = useCardLooks();

/** It becomes what a group finds, when one is added. */
const find = ref<GroupFind>({});
const isFiltered = computed(() => Object.keys(find.value).length > 0);
const sourceOf = computed(() => sourceNames(objects.all.value));

const words = computed(() => search.value.toLowerCase().split(/\s+/).filter(Boolean));
const found = computed(() =>
  filtered(find.value, objects.listed.value, objects.all.value)
    // Without anything that says where it belongs, it says where it comes from, since a name like "Temperature" is not enough.
    .map((object) => ({ id: object.id, name: objects.nameOf(object.id), note: tagValues(object, objects.app.groupBy).join(", ") || sourceOf.value(object.owner), look: looksOf(object)[0] }))
    .filter(({ name, note }) => words.value.every((word) => `${name} ${note}`.toLowerCase().includes(word))),
);
</script>

<template>
  <div class="picker">
    <div class="others">
      <button type="button" class="quiet" title="A text that divides the dashboard" @click="emit('add', { type: 'heading', text: 'Heading' })">+ Heading</button>
      <button type="button" class="quiet" title="A button that leads to another dashboard or page" @click="emit('add', { type: 'page-link' })">+ Page link</button>
      <button type="button" class="quiet" title="Finds its objects by itself, with the filters below" @click="emit('addGroup', { ...find })">+ Group</button>
    </div>
    <input v-model="search" type="search" aria-label="Search for something to add" :placeholder="objects.app.groupBy === undefined ? 'Search by name' : `Search by name or ${inWords(objects.app.groupBy).toLowerCase()}`" />
    <ObjectFilters v-model="find" :objects="objects" />
    <p v-if="!objects.isLoaded.value">Loading …</p>
    <p v-else-if="found.length === 0">{{ words.length > 0 || isFiltered ? "Nothing here fits the search and the filters." : "There is nothing to add yet." }}</p>
    <ul v-else aria-label="What can be added">
      <li v-for="{ id, name, note, look } in found" :key="id">
        <div class="row">
          <button type="button" class="quiet name" :title="`Adds ${name}`" @click="emit('add', { type: 'object', object: id }, look)">
            <span>{{ name }}</span><small v-if="note">{{ note }}</small>
          </button>
          <button v-if="!look || look.isOfNode" type="button" class="quiet more" :aria-expanded="opened === id" :aria-label="`Values of ${name}`" title="Its values, which can be added one by one" @click="opened = opened === id ? undefined : id">
            Values <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
          </button>
        </div>
        <PickerValues v-if="opened === id" :object="id" @add="(output) => emit('add', { type: 'value', object: id, output })" />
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

.others {
  display: flex;
  flex-wrap: wrap;
}

.others button {
  color: var(--f1-accent);
  white-space: nowrap;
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

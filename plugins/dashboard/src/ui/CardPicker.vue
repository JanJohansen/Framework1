<script setup lang="ts">
/** What can be added to a dashboard while it is edited: a heading, a page link, a group, an object, or one value of an object, which are listed below it when "Values" is opened. */
import { Icon, ProgressText } from "@f1/sdk/vue";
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

/** What only F1 needs is there when the user asks for it, or searches. */
const showsSystem = ref(false);
const systemCount = computed(() => objects.listed.value.filter(objects.isSystem).length);
const mustShowSystem = computed(() => words.value.length > 0);
const among = computed(() => (showsSystem.value || mustShowSystem.value ? objects.listed.value : objects.listed.value.filter((object) => !objects.isSystem(object))));
const found = computed(() =>
  filtered(find.value, among.value, objects.all.value)
    // Without anything that says where it belongs, it says where it comes from, since a name like "Temperature" is not enough.
    .map((object) => ({ id: object.id, name: objects.nameOf(object.id), note: tagValues(object, objects.app.groupBy).join(", ") || sourceOf.value(object.owner), look: looksOf(object)[0] }))
    .filter(({ name, note }) => words.value.every((word) => `${name} ${note}`.toLowerCase().includes(word))),
);
</script>

<template>
  <div class="picker">
    <div class="others" role="group" aria-label="Add">
      <button type="button" title="A text that divides the dashboard" @click="emit('add', { type: 'heading', text: 'Heading' })"><Icon name="heading" />Heading</button>
      <button type="button" title="A button that leads to another dashboard or page" @click="emit('add', { type: 'page-link' })"><Icon name="page-link" />Page link</button>
      <button type="button" title="Finds its objects by itself, with the filters below" @click="emit('addGroup', { ...find })"><Icon name="group" />Group</button>
    </div>
    <input v-model="search" type="search" aria-label="Search for something to add" :placeholder="objects.app.groupBy === undefined ? 'Search by name' : `Search by name or ${inWords(objects.app.groupBy).toLowerCase()}`" />
    <ObjectFilters v-model="find" :objects="objects" :among="among" />
    <label v-if="systemCount > 0" class="system" :title="mustShowSystem ? 'A search looks in all of them' : 'What F1 and its plugins need to work, such as settings'">
      <input type="checkbox" :checked="showsSystem || mustShowSystem" :disabled="mustShowSystem" @change="showsSystem = ($event.target as HTMLInputElement).checked" />
      Show system objects ({{ systemCount }})
    </label>
    <p v-if="!objects.isLoaded.value"><ProgressText text="Loading" /></p>
    <p v-else-if="found.length === 0">{{ words.length > 0 || isFiltered ? "Nothing here fits the search and the filters." : "There is nothing to add yet." }}</p>
    <ul v-else aria-label="What can be added">
      <li v-for="{ id, name, note, look } in found" :key="id">
        <div class="row">
          <button type="button" class="quiet name" :title="`Adds ${name}`" @click="emit('add', { type: 'object', object: id }, look)">
            <span>{{ name }}</span><small v-if="note">{{ note }}</small>
          </button>
          <button v-if="!look || look.isOfNode" type="button" class="quiet more" :aria-expanded="opened === id" :aria-label="`Values of ${name}`" title="Its values, which can be added one by one" @click="opened = opened === id ? undefined : id">
            Values <span class="arrow"><Icon name="down" /></span>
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
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr);
}

.others {
  display: grid;
  gap: calc(var(--f1-step) * 1.5);
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.others button {
  align-items: center;
  display: grid;
  gap: var(--f1-step);
  justify-items: center;
  padding: calc(var(--f1-step) * 2) var(--f1-step);
}

.system {
  align-items: center;
  color: var(--f1-quiet);
  cursor: pointer;
  display: flex;
  font-size: var(--f1-text-small);
  gap: calc(var(--f1-step) * 2);
  min-height: 1.5rem;
}

@media (pointer: coarse) {
  .system {
    min-height: var(--f1-control);
  }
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
  font-size: var(--f1-text-small);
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
  font-size: var(--f1-text-small);
  padding: 0 calc(var(--f1-step) * 1.5);
}

.arrow {
  display: inline-block;
  vertical-align: middle;
}

[aria-expanded="true"] .arrow {
  rotate: 180deg;
}
</style>

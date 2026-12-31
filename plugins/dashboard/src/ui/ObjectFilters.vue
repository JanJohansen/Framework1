<script setup lang="ts">
/** The filters for objects: each tag, such as the room, the type, where something comes from, and the flow. They are used for what can be added, and for what a group finds. */
import { computed } from "vue";
import { inWords, type ObjectSummary } from "@f1/sdk";
import { FilterChips, type Filter } from "@f1/sdk/vue";
import type { GroupFind } from "../types/layout.ts";
import { flowsIn, sourceNames, sourcesIn } from "./find-objects.ts";
import { typesIn } from "./group.ts";
import { chosenOf, findFrom, keyOfTag } from "./object-filters.ts";
import type { ObjectList } from "./use-object-list.ts";

const { objects, among } = defineProps<{ objects: ObjectList; /** Those that are filtered. */ among: readonly ObjectSummary[] }>();
const find = defineModel<GroupFind>({ required: true });

const filters = computed((): Filter[] => {
  // A tag that is chosen, but that nothing has any more, is still seen.
  const known = objects.tagFilters.value;
  const gone = Object.keys(find.value.tags ?? {}).filter((tag) => !known.some((each) => each.tag === tag));
  const tags = [...known, ...gone.map((tag) => ({ tag, title: inWords(tag), values: [] }))].map(({ tag, title, values }) => ({ tag, filter: filter(keyOfTag(tag), title, values.map((name) => ({ value: name, name }))) }));
  const everything = objects.all.value;
  return [
    ...tags.filter(({ tag }) => tag === objects.app.groupBy).map((each) => each.filter),
    filter("type", "Type", typesIn(among, objects.typeNames), objects.typeNames.several),
    ...tags.filter(({ tag }) => tag !== objects.app.groupBy).map((each) => each.filter),
    filter("owner", "From", sourcesIn(among, everything), sourceNames(everything)),
    filter("flow", "Flow", flowsIn(everything).map((id) => ({ value: id, name: objects.nameOf(id) })), objects.nameOf),
  ];
});
const chosen = computed(() => chosenOf(find.value));

/** What is chosen can be gone, such as a room without anything in it. It is still a value, so that one sees what is chosen. */
function filter(key: string, title: string, there: { value: string; name: string }[], nameOf = (value: string) => value): Filter {
  const missing = (chosen.value[key] ?? []).filter((value) => !there.some((each) => each.value === value));
  return { key, title, values: [...there, ...missing.map((value) => ({ value, name: nameOf(value) }))] };
}
</script>

<template>
  <FilterChips :filters="filters" :chosen="chosen" @update:chosen="(now) => (find = findFrom(now, find))" />
</template>

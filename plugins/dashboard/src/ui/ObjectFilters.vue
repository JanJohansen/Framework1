<script setup lang="ts">
/** The filters for objects: the type, where something comes from, the room and the flow. They are used for what can be added, and for what a group finds. */
import { computed } from "vue";
import { ChoiceControl } from "@f1/sdk/vue";
import type { GroupFind } from "../types/layout.ts";
import { flowsIn, roomsIn, sourceNames, sourcesIn } from "./find-objects.ts";
import { typesIn } from "./group.ts";
import type { ObjectList } from "./use-object-list.ts";

const { objects } = defineProps<{ objects: ObjectList }>();
const find = defineModel<GroupFind>({ required: true });

const all = "";
interface Filter {
  readonly part: keyof GroupFind;
  readonly label: string;
  readonly choices: { value: string; name: string }[];
}
const filters = computed((): Filter[] => {
  const [listed, everything] = [objects.listed.value, objects.all.value];
  return [
    filter("type", "Type", "All types", typesIn(listed, objects.typeNames), objects.typeNames.several),
    filter("owner", "From", "All plugins", sourcesIn(listed, everything), sourceNames(everything)),
    filter("room", "Room", "All rooms", roomsIn(listed).map((name) => ({ value: name, name })), (room) => room),
    filter("flow", "Flow", "All flows", flowsIn(everything).map((id) => ({ value: id, name: objects.nameOf(id) })), objects.nameOf),
  ].filter(({ choices }) => choices.length > 1);
});
/** What is chosen can be gone, such as a room without anything in it. It is still a choice, so that one sees what is chosen. */
function filter(part: keyof GroupFind, label: string, nothing: string, there: { value: string; name: string }[], nameOf: (value: string) => string): Filter {
  const chosen = find.value[part];
  const missing = chosen !== undefined && !there.some(({ value }) => value === chosen) ? [{ value: chosen, name: nameOf(chosen) }] : [];
  return { part, label, choices: [{ value: all, name: nothing }, ...there, ...missing] };
}

function choose(part: keyof GroupFind, wanted: string) {
  // What a flow has comes from several places: its own sliders and graphs, and the lamps that they are linked to.
  const isFlow = part === "flow" && wanted !== all;
  const kept = Object.entries(find.value).filter(([name]) => name !== part && !(isFlow && name === "owner"));
  find.value = Object.fromEntries(wanted === all ? kept : [...kept, [part, wanted]]);
}
</script>

<template>
  <ChoiceControl v-for="{ part, label, choices } in filters" :key="part" :label="label" :choices="choices" :model-value="find[part] ?? all" @update:model-value="(value) => choose(part, value)" />
</template>

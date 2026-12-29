<script setup lang="ts">
/** The filters for objects: the type, where something comes from, each tag, such as the room, and the flow. They are used for what can be added, and for what a group finds. */
import { computed } from "vue";
import { inWords } from "@f1/sdk";
import { ChoiceControl } from "@f1/sdk/vue";
import type { GroupFind } from "../types/layout.ts";
import { flowsIn, sourceNames, sourcesIn } from "./find-objects.ts";
import { typesIn } from "./group.ts";
import type { ObjectList } from "./use-object-list.ts";

const { objects } = defineProps<{ objects: ObjectList }>();
const find = defineModel<GroupFind>({ required: true });

const all = "";
interface Filter {
  readonly key: string;
  readonly label: string;
  readonly choices: { value: string; name: string }[];
  readonly chosen: string | undefined;
  choose(wanted: string | undefined): void;
}
const filters = computed((): Filter[] => {
  // A tag that is chosen, but that nothing has any more, is still seen.
  const known = objects.tagFilters.value;
  const gone = Object.keys(find.value.tags ?? {}).filter((tag) => !known.some((each) => each.tag === tag));
  const tagged = [...known, ...gone.map((tag) => ({ tag, title: inWords(tag), values: [] }))];
  const [listed, everything] = [objects.listed.value, objects.all.value];
  return [
    filter("type", "Type", "All types", typesIn(listed, objects.typeNames), objects.typeNames.several),
    filter("owner", "From", "All plugins", sourcesIn(listed, everything), sourceNames(everything)),
    ...tagged.map(tagFilter),
    filter("flow", "Flow", "All flows", flowsIn(everything).map((id) => ({ value: id, name: objects.nameOf(id) })), objects.nameOf),
  ].filter(({ choices }) => choices.length > 1);
});
/** What is chosen can be gone, such as a room without anything in it. It is still a choice, so that one sees what is chosen. */
function withMissing(label: string, nothing: string, chosen: string | undefined, there: { value: string; name: string }[], nameOf: (value: string) => string) {
  const missing = chosen !== undefined && !there.some(({ value }) => value === chosen) ? [{ value: chosen, name: nameOf(chosen) }] : [];
  return { label, chosen, choices: [{ value: all, name: nothing }, ...there, ...missing] };
}

function filter(part: "type" | "owner" | "flow", label: string, nothing: string, there: { value: string; name: string }[], nameOf: (value: string) => string): Filter {
  return {
    ...withMissing(label, nothing, find.value[part], there, nameOf),
    key: part,
    choose(wanted) {
      // What a flow has comes from several places: its own sliders and graphs, and the lamps that they are linked to.
      const { [part]: _before, owner, ...others } = find.value;
      const keepsOwner = part !== "owner" && owner !== undefined && !(part === "flow" && wanted !== undefined);
      find.value = { ...others, ...(keepsOwner && { owner }), ...(wanted !== undefined && { [part]: wanted }) };
    },
  };
}

function tagFilter({ tag, title, values }: { readonly tag: string; readonly title: string; readonly values: readonly string[] }): Filter {
  return {
    ...withMissing(title, `${title}: all`, find.value.tags?.[tag], values.map((name) => ({ value: name, name })), (value) => value),
    key: `tag:${tag}`,
    choose(wanted) {
      const { tags: { [tag]: _before, ...others } = {}, ...found } = find.value;
      const tags = { ...others, ...(wanted !== undefined && { [tag]: wanted }) };
      find.value = { ...found, ...(Object.keys(tags).length > 0 && { tags }) };
    },
  };
}
</script>

<template>
  <ChoiceControl v-for="{ key, label, choices, chosen, choose } in filters" :key="key" :label="label" :choices="choices" :model-value="chosen ?? all" @update:model-value="(value) => choose(value === all ? undefined : value)" />
</template>

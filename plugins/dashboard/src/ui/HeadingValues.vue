<script setup lang="ts">
/** Chooses the values in the heading of a group. An object is chosen first, and then which of its values. */
import { computed, ref } from "vue";
import { tagValues } from "@f1/sdk";
import { ChoiceControl, IconButton } from "@f1/sdk/vue";
import { mostValues, type GroupFind, type ShownValue } from "../types/layout.ts";
import { fitting } from "./group.ts";
import HeadingValue from "./HeadingValue.vue";
import PickerValues from "./PickerValues.vue";
import type { ObjectList } from "./use-object-list.ts";

const { values, objects, find } = defineProps<{ values: readonly ShownValue[]; objects: ObjectList; /** What the group finds. */ find: GroupFind }>();
const emit = defineEmits<{ change: [values: ShownValue[] | undefined] }>();

const chosen = ref("");
/** What belongs to the same place comes first, such as the sensor in the room. */
const choices = computed(() => {
  const near = new Set(fitting({ tags: find.tags }, objects.listed.value, objects.all.value).map(({ id }) => id));
  const listed = [...objects.listed.value].sort((first, second) => Number(near.has(second.id)) - Number(near.has(first.id)));
  return [{ value: "", name: "Choose an object …" }, ...listed.map((object) => ({ value: object.id, name: [objects.nameOf(object.id), ...tagValues(object, objects.app.groupBy)].join(", ") }))];
});
const isSame = (first: ShownValue, second: ShownValue) => first.object === second.object && first.output === second.output;
function add(output: string) {
  const added = { object: chosen.value, output };
  chosen.value = "";
  if (!values.some((each) => isSame(each, added))) emit("change", [...values, added]);
}
function remove(value: ShownValue) {
  const left = values.filter((each) => each !== value);
  emit("change", left.length > 0 ? left : undefined);
}
</script>

<template>
  <fieldset>
    <legend>Values in the heading</legend>
    <ul v-if="values.length > 0">
      <li v-for="value in values" :key="`${value.object}:${value.output}`">
        <span class="about">{{ objects.nameOf(value.object) }} <HeadingValue :value="value" /></span>
        <IconButton icon="remove" title="Remove" is-danger :label="`Remove ${objects.nameOf(value.object)} from the heading`" @click="remove(value)" />
      </li>
    </ul>
    <template v-if="values.length < mostValues">
      <ChoiceControl label="Object with a value for the heading" :choices="choices" :model-value="chosen" @update:model-value="(object) => (chosen = object)" />
      <PickerValues v-if="chosen" :key="chosen" :object="chosen" @add="add" />
    </template>
  </fieldset>
</template>

<style scoped>
fieldset {
  border: 0;
  display: grid;
  gap: calc(var(--f1-step) * 1.5);
  grid-template-columns: minmax(0, 1fr);
  margin: 0;
  min-width: 0;
  padding: 0;
}

legend {
  font-weight: 650;
  padding: 0 0 calc(var(--f1-step) * 1.5);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
}

.about {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>

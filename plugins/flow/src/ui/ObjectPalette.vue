<script setup lang="ts">
/** Every object that can be a node, divided by room or by what else the user chooses. */
import { computed, ref } from "vue";
import type { Choice, Scope } from "@f1/sdk";
import { ChoiceControl } from "@f1/sdk/vue";
import { flowTypes } from "../types/flow-types.ts";
import { groupings, objectGroups, type Grouping, type ListedObject } from "./palette.ts";
import PaletteGroups from "./PaletteGroups.vue";
import { useRemembered } from "./remembered.ts";
import type { Editor } from "./use-editor.ts";

const { f1, search, editor } = defineProps<{ f1: Scope; search: string; editor: Editor | undefined }>();
/** What F1 needs for itself, and what flows are made of. */
const notListed = ["type@1", "value-type@1", "client@1", "plugin@1", "recording-policy@1", "history@1", "link@1", flowTypes.flow, flowTypes.engine, flowTypes.scriptType];

const objects = f1.subscribe({ online: [true, false] });
/** The objects can come one by one at first, and are sorted once they are all there. */
const isLoaded = ref(false);
objects.ready.then(() => (isLoaded.value = true));

const by = useRemembered<Grouping>("group-by", "room");
const choices: Choice[] = Object.entries(groupings).map(([value, name]) => ({ value, name }));
const titleOfPlugin = (name: string) => objects.data[`plugin/${name}`]?.name ?? name;
/** The nodes of the open flow are in its drawing already. */
const isListed = ({ type, id }: { type: readonly string[]; id: string }) => !type.some((name) => notListed.includes(name)) && !(editor && id.startsWith(`${editor.flowId}/`));
const groups = computed(() => (isLoaded.value ? objectGroups((Object.values(objects.data) as ListedObject[]).filter(isListed), by.value, search, titleOfPlugin) : []));
</script>

<template>
  <div class="by">
    <span>Group by</span>
    <ChoiceControl label="Group by" :choices="choices" :model-value="by" @update:model-value="(chosen) => (by = chosen as Grouping)" />
  </div>
  <p v-if="!isLoaded">Loading …</p>
  <PaletteGroups v-else :key="by" :groups="groups" :name="by" :starts-open="false" :is-searching="search.trim() !== ''" :editor="editor" />
</template>

<style scoped>
.by {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  font-size: 0.85rem;
  gap: 0.6rem;
  justify-content: space-between;
  margin-bottom: 0.4rem;
  white-space: nowrap;
}

p {
  color: var(--f1-quiet);
}
</style>

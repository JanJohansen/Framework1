<script setup lang="ts">
/** Every object that can be a node, divided by room or by what else the user chooses. */
import { computed } from "vue";
import type { Choice, Scope } from "@f1/sdk";
import { ChoiceControl } from "@f1/sdk/vue";
import { groupings, objectGroups, type Grouping } from "./palette.ts";
import PaletteGroups from "./PaletteGroups.vue";
import { useRemembered } from "./remembered.ts";
import type { Editor } from "./use-editor.ts";
import { useObjectList } from "./use-object-list.ts";

const { f1, search, editor } = defineProps<{ f1: Scope; search: string; editor: Editor | undefined }>();
const { all, listed, isLoaded, typeNames } = useObjectList(f1);

const by = useRemembered<Grouping>("group-by", "room");
const choices: Choice[] = Object.entries(groupings).map(([value, name]) => ({ value, name }));
const titleOfPlugin = (name: string) => all.data[`plugin/${name}`]?.name ?? name;
/** The nodes of the open flow are in its drawing already. */
const isOfOthers = ({ id }: { id: string }) => !(editor && id.startsWith(`${editor.flowId}/`));
const groups = computed(() => (isLoaded.value ? objectGroups(listed.value.filter(isOfOthers), by.value, search, titleOfPlugin, typeNames) : []));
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

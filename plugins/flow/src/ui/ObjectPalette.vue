<script setup lang="ts">
/** Every object that can be a node, divided by a tag, such as the room, or by what else the user chooses. */
import { computed } from "vue";
import type { Scope } from "@f1/sdk";
import { ChoiceControl, ProgressText } from "@f1/sdk/vue";
import { groupingsFor, objectGroups, usualGrouping, type Grouping } from "./palette.ts";
import PaletteGroups from "./PaletteGroups.vue";
import { useRemembered } from "./remembered.ts";
import type { Editor } from "./use-editor.ts";
import { useObjectList } from "./use-object-list.ts";

const { f1, search, editor } = defineProps<{ f1: Scope; search: string; editor: Editor | undefined }>();
const { all, listed, isLoaded, tags, wording } = useObjectList(f1);

/** Empty until the user has chosen something else than what is usual. */
const chosen = useRemembered<Grouping | "">("group-by", "");
const choices = computed(() => groupingsFor(tags.value));
const by = computed(() => choices.value.find(({ value }) => value === chosen.value)?.value ?? choices.value.find(({ value }) => value === usualGrouping(wording.groupBy))?.value ?? "type");
const titleOfPlugin = (name: string) => all.data[`plugin/${name}`]?.name ?? name;
/** The nodes of the open flow are in its flow graph already. */
const isOfOthers = ({ id }: { id: string }) => !(editor && id.startsWith(`${editor.flowId}/`));
const groups = computed(() => (isLoaded.value ? objectGroups(listed.value.filter(isOfOthers), by.value, search, titleOfPlugin, wording) : []));
</script>

<template>
  <div class="by">
    <span>Group by</span>
    <ChoiceControl label="Group by" :choices="choices" :model-value="by" @update:model-value="(wanted) => (chosen = wanted as Grouping)" />
  </div>
  <p v-if="!isLoaded"><ProgressText text="Loading" /></p>
  <PaletteGroups v-else :key="by" :groups="groups" :name="by" :starts-open="false" :is-searching="search.trim() !== ''" :editor="editor" />
</template>

<style scoped>
.by {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  font-size: var(--f1-text-normal);
  gap: calc(var(--f1-step) * 2.5);
  justify-content: space-between;
  margin-bottom: calc(var(--f1-step) * 1.5);
  white-space: nowrap;
}

p {
  color: var(--f1-quiet);
}
</style>

<script setup lang="ts">
/** The tab with the saved views: a search, and the tree in which the user has organised them. */
import { ref } from "vue";
import { Icon, type TreeActions, TreeControl, type TreeEntry } from "@f1/sdk/vue";

defineProps<{ entries: readonly TreeEntry[]; actions: TreeActions; isLoaded: boolean; canChange: boolean; opened: string | undefined }>();
const emit = defineEmits<{ open: [view: string] }>();
const search = ref("");
</script>

<template>
  <div class="saved">
    <input v-model="search" type="search" aria-label="Search views" placeholder="Search views" />
    <TreeControl
      label="Views"
      leaf="view"
      :entries="entries"
      :actions="actions"
      :is-loaded="isLoaded"
      :search="search"
      :selected="opened"
      :may-edit="canChange"
      remove-question="Remove the view? What has been recorded stays."
      empty-text="There are no views yet. Choose outputs under “Build”, and then “Save view” above the drawing."
      @open="(view: string) => emit('open', view)"
    >
      <template #mark>
        <span class="mark"><Icon name="chart" /></span>
      </template>
    </TreeControl>
  </div>
</template>

<style scoped>
.saved {
  display: grid;
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr);
}

.mark {
  color: var(--f1-quiet);
  flex: none;
  font-size: var(--f1-text-small);
}
</style>

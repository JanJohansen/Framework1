<script setup lang="ts">
/** The tab with the saved views: a search, and the tree in which the user has organised them. */
import { ref } from "vue";
import { TreeControl, type TreeActions, type TreeEntry } from "@f1/sdk/vue";

defineProps<{ entries: readonly TreeEntry[]; actions: TreeActions; isLoaded: boolean; canChange: boolean; opened: string | undefined }>();
const emit = defineEmits<{ open: [view: string] }>();
const search = ref("");
</script>

<template>
  <div class="saved">
    <input v-model="search" type="search" aria-label="Search saved views" placeholder="Search saved views" />
    <TreeControl
      label="Saved views"
      leaf="view"
      :entries="entries"
      :actions="actions"
      :is-loaded="isLoaded"
      :search="search"
      :selected="opened"
      :may-edit="canChange"
      remove-question="Remove the saved view? What has been recorded stays."
      empty-text="There are no saved views yet. Choose outputs under “Build”, and then “Save view” above the drawing."
      @open="(view: string) => emit('open', view)"
    >
      <template #mark>
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M1.500 12l4-5 3.500 3 5.500-7" /></svg>
      </template>
    </TreeControl>
  </div>
</template>

<style scoped>
.saved {
  display: grid;
  gap: 0.5rem;
  grid-template-columns: minmax(0, 1fr);
}

svg {
  color: var(--f1-quiet);
  flex: none;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}
</style>

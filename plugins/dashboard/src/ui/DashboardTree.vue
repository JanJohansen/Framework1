<script setup lang="ts">
/** All dashboards, in the tree of folders that the administrators have made. */
import { ref } from "vue";
import { TreeControl, type TreeActions } from "@f1/sdk/vue";
import type { Boards } from "./use-boards.ts";
import { messageOf } from "./use-object.ts";

const { boards } = defineProps<{ boards: Boards; selected: string | undefined; mayEdit: boolean }>();
const emit = defineEmits<{ open: [board: string]; /** One that has just been made, and is empty. */ made: [board: string] }>();
const search = ref("");
const actions: TreeActions = {
  ...boards.actions,
  add: async (name, inside) => emit("made", await boards.create(name, undefined, inside)),
};
const isBoard = (key: string) => boards.byId.value.has(key);
/** Why a copy could not be made. What the tree does itself, it also says itself. */
const problem = ref("");
async function copy(board: string) {
  problem.value = "";
  try {
    emit("open", await boards.copy(board));
  } catch (error) {
    problem.value = messageOf(error);
  }
}
</script>

<template>
  <div class="dashboards">
    <input v-model="search" type="search" aria-label="Search dashboards" placeholder="Search dashboards" />
    <p v-if="problem" role="alert">{{ problem }}</p>
    <TreeControl
      label="Dashboards"
      leaf="dashboard"
      :entries="boards.entries.value"
      :actions="actions"
      :is-loaded="boards.isLoaded.value"
      :search="search"
      :selected="selected"
      :may-edit="mayEdit"
      remove-question="Remove the dashboard? What is shown on it stays, but the dashboard cannot be brought back."
      :empty-text="mayEdit ? 'There are no dashboards yet. One shows what you choose, such as lamps, temperatures and graphs, on one page.' : 'There are no dashboards yet. An administrator can make them, on a computer or a tablet.'"
      @open="(board: string) => emit('open', board)"
    >
      <template #mark>
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2 2h5v7H2zM9 2h5v4H9zM9 8h5v6H9zM2 11h5v3H2z" /></svg>
      </template>
      <template #menu="{ key }">
        <button v-if="isBoard(key)" type="button" class="quiet" @click="copy(key)">Copy</button>
      </template>
    </TreeControl>
  </div>
</template>

<style scoped>
.dashboards {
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
  stroke-linejoin: round;
  stroke-width: 1.4;
}

p {
  color: var(--f1-bad);
  margin: 0;
}
</style>

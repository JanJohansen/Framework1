<script setup lang="ts">
/** The columns of the board of a team, in their order, while its plan is changed: their names, who works in them, and new ones. */
import { ref } from "vue";
import type { ColumnType } from "../types/own-types.ts";
import { addColumn, moveColumn, removeColumn, renameColumn, setWorker } from "./edit-plan.ts";
import type { PlanEditor } from "./use-plan-editor.ts";

const { editor } = defineProps<{ editor: PlanEditor }>();
const { plan, names, change } = editor;

const about: Record<ColumnType, string> = { describe: "Tasks get their description", queue: "Waits until somebody is free", work: "Somebody works", approve: "You approve", done: "Finished" };
const newTypes = [["work", "New work"], ["queue", "Waiting"], ["approve", "For approval"], ["describe", "Pending"]] as const;
const isAdding = ref(false);
function add(type: ColumnType, name: string) {
  change(addColumn(plan.value, type, name));
  isAdding.value = false;
}
const isThere = (type: ColumnType) => plan.value.columns.some((column) => column.type === type);
</script>

<template>
  <section class="columns" aria-label="Columns of the board">
    <div v-for="(column, index) in plan.columns" :key="column.key" class="column" role="group" :aria-label="column.name">
      <input :value="column.name" maxlength="40" aria-label="Name of the column" @input="(event) => change(renameColumn(plan, column.key, (event.target as HTMLInputElement).value), `name of ${column.key}`)" />
      <small>{{ about[column.type] }}</small>
      <label v-for="{ key } in column.type === 'work' ? plan.places : []" :key="key"><input type="checkbox" :checked="column.places?.includes(key)" @change="(event) => change(setWorker(plan, column.key, key, (event.target as HTMLInputElement).checked))" />{{ names.get(key) }}</label>
      <div v-if="column.type !== 'done'" class="buttons">
        <button type="button" class="quiet" aria-label="Move to the left" title="Move to the left" :disabled="index === 0" @click="change(moveColumn(plan, column.key, -1))">‹</button>
        <button type="button" class="quiet" aria-label="Move to the right" title="Move to the right" :disabled="index >= plan.columns.length - 2" @click="change(moveColumn(plan, column.key, 1))">›</button>
        <button type="button" class="quiet" aria-label="Remove the column" title="Remove the column" @click="change(removeColumn(plan, column.key))">✕</button>
      </div>
    </div>
    <div class="column new">
      <button v-if="!isAdding" type="button" class="quiet" @click="isAdding = true">+ Column</button>
      <template v-else>
        <button v-for="[type, name] in newTypes.filter(([type]) => type !== 'describe' || !isThere(type))" :key="type" type="button" class="quiet" @click="add(type, name)">{{ about[type] }}</button>
        <button type="button" class="quiet" @click="isAdding = false">Cancel</button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.columns { border-top: 1px solid var(--f1-line); display: flex; flex: none; gap: calc(var(--f1-step) * 2); max-height: 17rem; overflow: auto; padding: calc(var(--f1-step) * 2.5); }
.column { background: var(--f1-raised); border-radius: var(--f1-radius); display: flex; flex: 1 0 8.4rem; flex-direction: column; gap: var(--f1-step); max-width: 15rem; padding: calc(var(--f1-step) * 2); }
.column > input { font-weight: 600; min-width: 0; width: 100%; }
small { color: var(--f1-quiet); }
label { align-items: center; display: flex; font-size: var(--f1-text-normal); gap: calc(var(--f1-step) * 1.5); min-height: 0; }
label input { height: 1rem; min-height: 0; width: 1rem; }
.buttons { display: flex; margin-top: auto; }
.buttons button { min-width: var(--f1-control); }
.new { background: none; border: 1px dashed var(--f1-line); justify-content: center; }
</style>

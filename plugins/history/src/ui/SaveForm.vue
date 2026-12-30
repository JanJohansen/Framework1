<script setup lang="ts">
/** What is asked when a view is saved: its name and folder when it is new, and which period it shows. */
import { computed, onMounted, ref, useTemplateRef } from "vue";
import { periodText } from "@f1/sdk";
import type { SeenHistory } from "../types/saved-view.ts";
import { lastText } from "./period.ts";

const { seen, isNew, isFixed = false, folder = "" } = defineProps<{
  seen: SeenHistory;
  isNew: boolean;
  /** Whether the view that is changed has a fixed period, which is then what is chosen at first. */
  isFixed?: boolean;
  folders: readonly { key: string; path: string }[];
  /** What is chosen at first. */
  folder?: string;
  isBusy: boolean;
  problem: string;
}>();
const emit = defineEmits<{ save: [seen: SeenHistory, name: string, inside?: string]; cancel: [] }>();

const name = ref("");
const inside = ref(folder);
const period = ref<"last" | "exact">(isFixed ? "exact" : "last");
/** What is seen now has an end from the moment when the question is asked. */
const end = seen.period.to ?? Date.now();
const last = computed(() => lastText(seen.period.length));
const field = useTemplateRef("field");
onMounted(() => field.value?.focus());

function save() {
  if (isNew && name.value.trim() === "") return;
  const { length } = seen.period;
  emit("save", { ...seen, period: period.value === "last" ? { length } : { length, to: end } }, name.value.trim(), inside.value || undefined);
}
</script>

<template>
  <form class="card" :aria-label="isNew ? 'Save a new view' : 'Save the view'" @submit.prevent="save" @keydown.esc.stop="emit('cancel')">
    <label v-if="isNew" class="named">Name <input ref="field" v-model="name" type="text" maxlength="80" /></label>
    <label v-if="isNew && folders.length > 0" class="named">
      Folder
      <select v-model="inside">
        <option value="">At the top</option>
        <option v-for="{ key, path } in folders" :key="key" :value="key">{{ path }}</option>
      </select>
    </label>
    <fieldset>
      <legend>It always shows</legend>
      <label><input v-model="period" type="radio" name="period" value="last" /> {{ last.charAt(0).toUpperCase() + last.slice(1) }}</label>
      <label><input v-model="period" type="radio" name="period" value="exact" /> {{ periodText(end - seen.period.length, end) }}</label>
    </fieldset>
    <p v-if="problem" role="alert">{{ problem }}</p>
    <div class="buttons">
      <button type="submit" class="primary" :disabled="isBusy || (isNew && name.trim() === '')">Save</button>
      <button type="button" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
  max-width: 28rem;
  padding: calc(var(--f1-step) * 3.5) calc(var(--f1-step) * 4);
}

.named {
  display: grid;
  gap: var(--f1-step);
}

fieldset {
  border: 0;
  margin: 0;
  padding: 0;
}

fieldset label {
  align-items: center;
  cursor: pointer;
  display: flex;
  font-variant-numeric: tabular-nums;
  gap: calc(var(--f1-step) * 2);
  min-height: var(--f1-control);
}

legend {
  padding: 0;
}

p {
  color: var(--f1-bad);
  margin: 0;
}

.buttons {
  display: flex;
  gap: calc(var(--f1-step) * 2);
}
</style>

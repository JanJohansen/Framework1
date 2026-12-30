<script setup lang="ts">
/** Above the drawing: which saved view is open, whether one sees something else than it has, and what can be done about that. It also asks what is needed to save. */
import { computed, ref, watch } from "vue";
import type { SeenHistory } from "../types/saved-view.ts";
import type { BrowsePlace } from "./address.ts";
import SaveForm from "./SaveForm.vue";
import type { SavedView, SavedViews } from "./use-saved-views.ts";

const { place, view, views } = defineProps<{ /** With what one sees. */ place: BrowsePlace; /** The one that is open, if it exists. */ view: SavedView | undefined; views: SavedViews }>();
const emit = defineEmits<{ /** Shows the view as it is saved. */ open: [view: string] }>();
/** What is being asked: about a new view, or the period of the one that is open. */
const asking = defineModel<"new" | "period">("asking");

const isBusy = ref(false);
const problem = ref("");
watch(asking, () => (problem.value = ""));
const canSave = computed(() => views.canChange.value && place.shown.length > 0 && !isBusy.value);

/** Runs something that F1 can refuse, and then shows the view that it was about. */
async function run(what: () => Promise<string>) {
  isBusy.value = true;
  problem.value = "";
  try {
    const saved = await what();
    asking.value = undefined;
    emit("open", saved);
  } catch (error) {
    problem.value = (error as Error).message;
  } finally {
    isBusy.value = false;
  }
}
const seenIn = ({ shown, period, logsNumbers }: SeenHistory): SeenHistory => ({ shown, period, ...(logsNumbers && { logsNumbers }) });
const saveAs = (id: string, seen: SeenHistory) => run(async () => (await views.save(id, seenIn(seen)), id));
/** Whether a view shows the latest time or a certain one is the user's choice, so another moment is not saved without asking. */
function save(opened: SavedView) {
  const { to } = place.period;
  if (to === opened.seen.period.to || to === undefined) saveAs(opened.id, place);
  else asking.value = "period";
}
function saveForm(seen: SeenHistory, name: string, inside?: string) {
  if (asking.value === "period" && view) saveAs(view.id, seen);
  else run(() => views.create(name, seenIn(seen), inside));
}
</script>

<template>
  <div v-if="place.view !== undefined" class="bar">
    <h2>{{ view ? view.name : "This view does not exist any more" }}</h2>
    <template v-if="view && place.isChanged">
      <span class="differs">Differs from what is saved</span>
      <button type="button" class="primary" :disabled="!canSave" @click="save(view)">Save</button>
      <button type="button" :disabled="!canSave" @click="asking = 'new'">Save as new …</button>
      <button type="button" @click="emit('open', view.id)">Go back</button>
    </template>
    <button v-else-if="!view && place.shown.length > 0" type="button" :disabled="!canSave" @click="asking = 'new'">Save as new …</button>
  </div>
  <p v-if="problem && !asking" class="problem" role="alert">{{ problem }}</p>
  <SaveForm v-if="asking && place.shown.length > 0" :key="asking" :seen="seenIn(place)" :is-new="asking === 'new'" :is-fixed="view?.seen.period.to !== undefined" :folders="views.folders.value" :folder="view && views.folderOf(view.id)" :is-busy="isBusy" :problem="problem" @save="saveForm" @cancel="asking = undefined" />
</template>

<style scoped>
.bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
  min-height: var(--f1-control);
}

h2 {
  font-size: var(--f1-text-large);
  margin: 0 calc(var(--f1-step) * 2) 0 0;
  overflow-wrap: anywhere;
}

.differs {
  color: var(--f1-warning);
  font-size: var(--f1-text-normal);
  margin-right: var(--f1-step);
}

.problem {
  color: var(--f1-bad);
  margin: 0;
}
</style>

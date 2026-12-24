<script setup lang="ts">
/**
 * The configuration of an object: one row for each field that the types and the object describe, with the same controls as the inputs. Only an administrator can
 * change it; anybody else sees the values. A typed or chosen value is kept as a draft until the owner's value shows it, so that a
 * value the owner refuses stays where the user put it. A value that does not fit its type is shown next to its field, and holds
 * back the save. A secret text shows only whether it is set, and a new one can be typed in but never read back.
 */
import { reactive, ref, watch } from "vue";
import { colorText } from "@f1/sdk";
import FieldControl from "./FieldControl.vue";
import PortRow from "./PortRow.vue";
import { textOf } from "./object-details.ts";
import { changesOf, shownValueOf, type ConfigRow } from "./configuration.ts";

const { rows } = defineProps<{
  rows: readonly ConfigRow[];
  canChange: boolean;
  /** What is wrong with the configuration as a whole, such as why the owner cannot use it. */
  failures: readonly string[];
}>();
const emit = defineEmits<{ save: [changes: Record<string, unknown>] }>();

/** What the user has typed or chosen, by field name. */
const drafts = reactive<Record<string, unknown>>({});
/** The problem with a draft, by field name. It is shown next to the field until the draft changes. */
const problems = ref<Record<string, string>>({});

// A draft is dropped once the value that is shown is the same, which is when the owner has it. A secret text can not be compared, so it is dropped when it is saved.
watch(
  () => rows,
  () => {
    for (const row of rows) {
      if (Object.hasOwn(drafts, row.name) && !row.secret && JSON.stringify(shownValueOf(row)) === JSON.stringify(drafts[row.name])) {
        delete drafts[row.name];
      }
    }
  },
  { deep: true },
);

/** What a control shows: the draft, or else the value that is shown. A secret text shows nothing. */
function currentOf(row: ConfigRow): unknown {
  if (drafts[row.name] !== undefined) return drafts[row.name];
  return row.secret ? "" : shownValueOf(row);
}

/** Whether the button that takes away what is set is there: something is set, and it is not being changed. */
const canBeCleared = (row: ConfigRow) => row.isSet && !Object.hasOwn(drafts, row.name);

function setDraft(row: ConfigRow, value: unknown) {
  drafts[row.name] = value;
  delete problems.value[row.name];
}

/** Sends every draft as one change of the configuration, unless a value does not fit its type. */
function save() {
  const result = changesOf(rows, drafts);
  problems.value = result.problems;
  if (Object.keys(result.problems).length > 0) return;
  if (Object.keys(result.changes).length === 0) return;
  emit("save", result.changes);
  for (const row of rows) if (row.secret && Object.hasOwn(result.changes, row.name)) delete drafts[row.name];
}

/** What somebody sees who cannot change it. */
function readingOf(row: ConfigRow): string {
  const value = shownValueOf(row);
  return value === undefined ? "not set" : `${colorText(value) ?? textOf(value)}${row.unit ? ` ${row.unit}` : ""}`;
}
</script>

<template>
  <template v-if="!canChange">
    <PortRow v-for="row in rows" :key="row.name" :name="row.label" :description="row.description">{{ readingOf(row) }}</PortRow>
  </template>
  <!-- The browser must not refuse a value before the checks of the type do, since they show the reason below the field. -->
  <form v-else novalidate @submit.prevent="save">
    <PortRow v-for="row in rows" :key="row.name" :name="row.label" :description="row.description">
      <span class="field">
        <FieldControl :id="`config-${row.name}`" :row="row" :model-value="currentOf(row)" @update:model-value="(value) => setDraft(row, value)" />
        <button v-if="canBeCleared(row)" type="button" class="quiet" :aria-label="`Clear ${row.label}`" title="Takes away what is set here, so that the default is used if there is one" @click="emit('save', { [row.name]: null })">×</button>
        <!-- Keeps the controls of all rows below each other. -->
        <button v-else-if="rows.some(canBeCleared)" type="button" class="quiet room" disabled aria-hidden="true">×</button>
      </span>
      <template v-if="problems[row.name]" #below><p class="problem" role="alert">{{ problems[row.name] }}</p></template>
    </PortRow>
    <p class="actions">
      <span v-for="failure in failures" :key="failure" class="problem" role="alert">{{ failure }}</span>
      <button type="submit">Save configuration</button>
    </p>
  </form>
</template>

<style scoped>
p {
  margin: 0;
}

.field {
  align-items: center;
  display: flex;
  gap: 0.25rem;
  justify-content: flex-end;
  max-width: 100%;
}

.room {
  visibility: hidden;
}

.problem {
  color: var(--f1-bad);
}

.actions {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: flex-end;
  padding: 0.6rem 1rem;
}
</style>

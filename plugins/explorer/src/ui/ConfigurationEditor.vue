<script setup lang="ts">
/**
 * The configuration of an object: one control for each field that the types and the object describe. Only an administrator can
 * change it; anybody else sees the values. A typed or chosen value is kept as a draft until the owner's value shows it, so that a
 * value the owner refuses stays where the user put it. A value that does not fit its type is shown next to its field, and holds
 * back the save. A secret text shows only whether it is set, and a new one can be typed in but never read back.
 */
import { computed, reactive, ref, watch } from "vue";
import { changesOf, shownValueOf, valueFromText, type ConfigRow } from "./configuration.ts";
import { labelOf } from "./object-details.ts";

const { rows, canChange, failure = "" } = defineProps<{ rows: readonly ConfigRow[]; canChange: boolean; failure?: string }>();
const emit = defineEmits<{ save: [changes: Record<string, unknown>] }>();

/** What the user has typed or chosen, by field name. */
const drafts = reactive<Record<string, unknown>>({});
/** The problem with a draft, by field name. It is shown next to the field until the draft changes. */
const problems = ref<Record<string, string>>({});
const hasDrafts = computed(() => Object.keys(drafts).length > 0);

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

function targetOf(event: Event): HTMLInputElement | HTMLSelectElement {
  return event.target as HTMLInputElement | HTMLSelectElement;
}
</script>

<template>
  <div class="configuration-editor">
    <dl v-if="!canChange">
      <template v-for="row in rows" :key="row.name">
        <dt :title="row.description || undefined">{{ labelOf(row.name) }}</dt>
        <dd>
          <span v-if="row.secret">{{ shownValueOf(row) }}</span>
          <span v-else>{{ shownValueOf(row) }}<span v-if="row.unit"> {{ row.unit }}</span></span>
        </dd>
      </template>
    </dl>

    <!-- The browser must not refuse a value before the checks of the type do, since they show the reason next to the field. -->
    <form v-else novalidate @submit.prevent="save">
      <div v-for="row in rows" :key="row.name" class="field">
        <label :for="`config-${row.name}`">{{ labelOf(row.name) }}</label>
        <input
          v-if="row.control === 'checkbox'"
          :id="`config-${row.name}`"
          type="checkbox"
          :checked="currentOf(row) === true"
          @change="setDraft(row, ($event.target as HTMLInputElement).checked)"
        />
        <input
          v-else-if="row.control === 'number'"
          :id="`config-${row.name}`"
          type="number"
          :min="typeof row.min === 'number' ? row.min : undefined"
          :max="typeof row.max === 'number' ? row.max : undefined"
          :value="String(currentOf(row) ?? '')"
          @input="setDraft(row, valueFromText(row, targetOf($event as Event).value))"
        />
        <select
          v-else-if="row.control === 'choice'"
          :id="`config-${row.name}`"
          :value="row.choices.findIndex((choice) => choice === currentOf(row))"
          @change="setDraft(row, row.choices[Number(targetOf($event as Event).value)])"
        >
          <option v-for="(choice, index) in row.choices" :key="index" :value="index">{{ String(choice) }}</option>
        </select>
        <input
          v-else-if="row.secret"
          :id="`config-${row.name}`"
          type="password"
          autocomplete="new-password"
          :placeholder="row.isSet ? 'set, type to change' : 'not set'"
          :value="currentOf(row)"
          @input="setDraft(row, targetOf($event as Event).value)"
        />
        <input
          v-else
          :id="`config-${row.name}`"
          type="text"
          :value="String(currentOf(row) ?? '')"
          @input="setDraft(row, targetOf($event as Event).value)"
        />
        <span v-if="row.unit" class="unit">{{ row.unit }}</span>
        <span v-if="row.description" class="description">{{ row.description }}</span>
        <span v-if="problems[row.name]" class="problem" role="alert">{{ problems[row.name] }}</span>
      </div>
      <p class="actions">
        <button type="submit" :disabled="!hasDrafts">Save configuration</button>
        <span v-if="failure" class="problem" role="alert">{{ failure }}</span>
      </p>
    </form>
  </div>
</template>

<style scoped>
.configuration-editor dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.25rem 0.75rem;
  margin: 0;
}
.configuration-editor dt {
  font-weight: 600;
}
.configuration-editor dd {
  margin: 0;
}
.field {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.25rem 0.75rem;
  align-items: center;
  margin-bottom: 0.5rem;
}
.field .description,
.field .unit,
.field .problem {
  grid-column: 2;
  font-size: 0.9em;
}
.field .problem,
.problem {
  color: var(--f1-bad);
}
.actions {
  margin: 0.5rem 0 0;
}
</style>

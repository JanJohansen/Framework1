<script setup lang="ts">
/**
 * The configuration of an object: one row for each field that the types and the object describe, with the control that fits it. The page provides it to
 * all plugins as `ConfigurationEditor`, so that it is the same wherever an object is configured. It follows the object by itself.
 *
 * Only an administrator can change it; anybody else sees the values. A typed or chosen value is kept as a draft until the owner's value shows it, so
 * that a value the owner refuses stays where the user put it. A value that does not fit its type is shown next to its field, and holds back the save.
 * A secret text shows only whether it is set, and a new one can be typed in but never read back.
 */
import { computed, reactive, ref, shallowRef, watch } from "vue";
import { colorText, configChangesOf, configRowsOf, ownValueText, shownConfigValue, standardTypeOf, type ConfigRow, type Described, type LiveObject, type Subscription } from "@f1/sdk";
import { tellEditing, useF1 } from "@f1/sdk/vue";
import ValueControl from "./ValueControl.vue";

const { object: id } = defineProps<{ object: string }>();

const f1 = useF1();
const subscription = f1.subscribe(id) as Subscription<LiveObject | undefined>;
/** This browser's own client, which says whether it is an administrator. The hub checks the same before it changes anything. */
const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
const canChange = computed(() => me.data?.outputs?.administrator?.value === true);

const described = shallowRef<Described>();
// Again when the object appears, and when it is announced in another way, such as by a new version of its plugin.
watch(
  () => JSON.stringify([subscription.data?.type, subscription.data?.definition, subscription.data?.online]),
  async (_now, _before, onCleanup) => {
    let isLatest = true;
    onCleanup(() => (isLatest = false));
    const result = await f1.describe(id).catch(() => undefined);
    if (isLatest && result) described.value = result;
  },
  { immediate: true },
);
const rows = computed(() => configRowsOf(described.value?.config ?? {}, subscription.data?.config));

/** What the user has typed or chosen, by field name. */
const drafts = reactive<Record<string, unknown>>({});
tellEditing(() => Object.keys(drafts).length > 0);
/** The problem with a draft, by field name. It is shown next to the field until the draft changes. */
const problems = ref<Record<string, string>>({});
/** While somebody types in a field that gives its value only when it is left, such as a number. Enter and a click must save it then, so the button waits for nothing. */
const isTyping = ref(false);
/** Whether there is something to save. */
const hasChanges = computed(() => isTyping.value || Object.keys(drafts).length > 0);
/** Why the last save was refused. */
const refusal = ref("");
/** What is wrong with the configuration as a whole: why it was not saved, or else what the owner says about it. The SDK of the owner begins those texts so. */
const failures = computed(() => {
  if (refusal.value) return [refusal.value];
  const start = "Configuration: ";
  const errors = subscription.data?.outputs?.error?.value;
  return (Array.isArray(errors) ? (errors as string[]) : []).filter((error) => error.startsWith(start)).map((error) => error.slice(start.length));
});

// A draft is dropped once the value that is shown is the same, which is when the owner has it. A secret text can not be compared, so it is dropped when it is saved.
watch(rows, () => {
  for (const row of rows.value) {
    if (Object.hasOwn(drafts, row.name) && !row.secret && JSON.stringify(shownConfigValue(row)) === JSON.stringify(drafts[row.name])) delete drafts[row.name];
  }
});

/** What a control shows: the draft, or else the value that is shown. */
const currentOf = (row: ConfigRow): unknown => drafts[row.name] ?? shownConfigValue(row);

/** Whether the button that takes away what is set is there: something is set, and it is not being changed. */
const canBeCleared = (row: ConfigRow) => row.isSet && !Object.hasOwn(drafts, row.name);

/** What is the same as before is nothing to save. */
function setDraft(row: ConfigRow, value: unknown) {
  if (row.secret ? value === "" : JSON.stringify(value) === JSON.stringify(shownConfigValue(row))) delete drafts[row.name];
  else drafts[row.name] = value;
  delete problems.value[row.name];
}

async function send(changes: Record<string, unknown>) {
  refusal.value = "";
  try {
    await f1.patch(id, { config: changes });
  } catch (error) {
    refusal.value = error instanceof Error ? error.message : String(error);
  }
}

/** Sends every draft as one change of the configuration, unless a value does not fit its type. */
function save() {
  isTyping.value = false;
  const result = configChangesOf(rows.value, drafts);
  problems.value = result.problems;
  if (Object.keys(result.changes).length === 0) return;
  void send(result.changes);
  for (const row of rows.value) if (row.secret && Object.hasOwn(result.changes, row.name)) delete drafts[row.name];
}

/** What somebody sees who cannot change it. */
function readingOf(row: ConfigRow): string {
  const value = shownConfigValue(row);
  if (value === undefined) return "not set";
  const own = row.secret ? undefined : ownValueText(value, row.valueType);
  if (own !== undefined) return own;
  const choices = standardTypeOf(row.valueType).choices as readonly { value: unknown; name?: string }[] | undefined;
  const text = colorText(value) ?? choices?.find((choice) => choice.value === value)?.name ?? (typeof value === "object" ? JSON.stringify(value) : String(value));
  return row.unit ? `${text} ${row.unit}` : text;
}
</script>

<template>
  <!-- The browser must not refuse a value before the checks of the type do, since they show the reason below the field. -->
  <component :is="canChange ? 'form' : 'div'" v-if="rows.length > 0" data-frame class="configuration" :novalidate="canChange || undefined" @submit.prevent="save" @input="isTyping = true" @change="isTyping = false" @focusout="isTyping = false">
    <div v-for="row in rows" :key="row.name" class="row" :data-field="row.name">
      <span class="what">{{ row.label }}<small v-if="row.description">{{ row.description }}</small></span>
      <span v-if="!canChange" class="value">{{ readingOf(row) }}</span>
      <span v-else class="value">
        <input v-if="row.secret" type="password" autocomplete="new-password" :aria-label="row.label" :placeholder="row.isSet ? 'set, type to change' : 'not set'" :value="drafts[row.name] ?? ''" @input="setDraft(row, ($event.target as HTMLInputElement).value)" />
        <ValueControl v-else :label="row.label" :value-type="row.valueType" :model-value="currentOf(row)" @update:model-value="(value) => setDraft(row, value)" />
        <button v-if="canBeCleared(row)" type="button" class="quiet" :aria-label="`Clear ${row.label}`" title="Takes away what is set here, so that the default is used if there is one" @click="send({ [row.name]: null })">×</button>
        <!-- Keeps the controls of all rows below each other. -->
        <button v-else-if="rows.some(canBeCleared)" type="button" class="quiet room" disabled aria-hidden="true">×</button>
      </span>
      <p v-if="problems[row.name]" class="problem" role="alert">{{ problems[row.name] }}</p>
    </div>
    <p v-if="canChange" class="actions">
      <span v-for="failure in failures" :key="failure" class="problem" role="alert">{{ failure }}</span>
      <button type="submit" :disabled="!hasChanges">Save configuration</button>
    </p>
  </component>
</template>

<style scoped>
p {
  margin: 0;
}

/* The menu of a colour is placed in the row. */
.row {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  box-sizing: border-box;
  column-gap: calc(var(--f1-step) * 4);
  display: grid;
  grid-template-columns: minmax(5.5rem, 1fr) minmax(0, auto);
  min-height: 3.1rem;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
  position: relative;
}

/* What is open in a row is above the rows below it. */
.row:has(details[open], :hover, :focus) {
  z-index: 1;
}

.what {
  display: grid;
  font-weight: 550;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: normal;
}

.value {
  align-items: center;
  display: flex;
  font-variant-numeric: tabular-nums;
  gap: var(--f1-step);
  justify-content: flex-end;
  max-width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
}

.room {
  visibility: hidden;
}

.problem {
  color: var(--f1-bad);
}

.row .problem {
  grid-column: 1 / -1;
}

.actions {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 3);
  justify-content: flex-end;
  padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 4);
}

@media (max-width: 700px) {
  .row {
    grid-template-columns: minmax(0, 1fr);
    padding-inline: calc(var(--f1-step) * 3);
    row-gap: calc(var(--f1-step) * 1.5);
  }
}
</style>

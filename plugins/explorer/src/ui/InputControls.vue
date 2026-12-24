<script setup lang="ts">
/**
 * The inputs of the selected object, one row each: the name of the input, then the control that sets it. The control shows how the object
 * is, or what was asked for last, so the row does not repeat it. A switch, a slider, a number, a choice or a colour is sent as soon as the user has changed it, so there is no button to press. A text, which is typed in, is sent with its Set button. Anybody may set
 * an input, not only an administrator. A value that does not fit its type is shown under the row and nothing is sent, and what the owner
 * refuses is shown there too. Debug ports are not here, since they are read only.
 */
import { reactive, ref, watch } from "vue";
import { checkConfigValue, type ConfigRow } from "./configuration.ts";
import type { InputRow } from "./port-controls.ts";
import FieldControl from "./FieldControl.vue";

const { inputs, setInput } = defineProps<{
  inputs: readonly InputRow[];
  /** Sends one input. It fails with the owner's text when the owner refuses. */
  setInput: (name: string, value: unknown) => Promise<void>;
}>();

/** The value that the user has set, until the object has it too. A control shows it, so that it does not jump back in between. */
const drafts = reactive<Record<string, unknown>>({});
const failures = reactive<Record<string, string>>({});
/** The input that is being sent, so that no other is sent meanwhile. */
const sending = ref("");

/** A switch, a slider, a number, a choice and a colour are sent at once. A text is sent with its Set button, since it is typed in. */
function sendsAtOnce(row: ConfigRow): boolean {
  return !row.secret && row.control !== "text";
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** What the control shows: the value that was set, or else the value that the object has. */
function shownOf(row: ConfigRow): unknown {
  return drafts[row.name] !== undefined ? drafts[row.name] : row.value;
}

/** The user has changed a control. One that is sent at once is sent now. */
async function changed(row: ConfigRow, value: unknown) {
  drafts[row.name] = value;
  if (sendsAtOnce(row)) await send(row);
}

/** Sends an input with the value that was set. A value that does not fit is shown and not sent. */
async function send(row: ConfigRow) {
  delete failures[row.name];
  const value = drafts[row.name];
  const problem = checkConfigValue(row, value);
  if (problem) return (failures[row.name] = problem);
  sending.value = row.name;
  try {
    await setInput(row.name, value);
  } catch (error) {
    delete drafts[row.name];
    failures[row.name] = messageOf(error);
  } finally {
    sending.value = "";
  }
}

/** When the object changes its inputs, the values that were set are no longer needed: the object has its own now. */
watch(
  () => inputs.map((row) => JSON.stringify(row.value)),
  () => {
    for (const row of inputs) if (sendsAtOnce(row)) delete drafts[row.name];
  },
);
</script>

<template>
  <section v-if="inputs.length > 0" aria-label="Inputs" class="inputs">
    <h3>Inputs</h3>
    <div v-for="row in inputs" :key="row.name" class="input">
      <label :for="`input-${row.name}`" class="name" :title="row.description || undefined">{{ row.label }}</label>
      <div class="entry">
        <FieldControl :id="`input-${row.name}`" :row="row" :label="row.label" :disabled="!row.isPresent" :model-value="shownOf(row)" @update:model-value="(value) => changed(row, value)" />
        <button v-if="!sendsAtOnce(row)" type="button" :aria-label="`Set ${row.label}`" :disabled="!row.isPresent || drafts[row.name] === undefined || sending !== ''" @click="send(row)">Set</button>
      </div>
      <span v-if="failures[row.name]" class="problem" role="alert">{{ failures[row.name] }}</span>
    </div>
  </section>
</template>

<style scoped>
h3 {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  margin: 0 0 0.35rem;
  text-transform: uppercase;
}

/* One row per input: the name on the left, the control on the right. Both give way in a narrow panel, the name first. */
.input {
  align-items: center;
  column-gap: 0.75rem;
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  margin-bottom: 0.6rem;
  row-gap: 0.25rem;
}

.name {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.entry {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  min-width: 0;
}

.problem {
  color: var(--f1-bad);
  grid-column: 1 / -1;
}
</style>

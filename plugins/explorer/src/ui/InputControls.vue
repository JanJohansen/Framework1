<script setup lang="ts">
/**
 * The inputs of the selected object, one row each: its name, what it is now, and the control that sets it. A switch, a slider, a number or
 * a choice is sent as soon as the user has changed it, so there is no button to press. A text, which is typed in, is sent with its Set
 * button. Anybody may set an input, not only an administrator. A value that does not fit its type is shown next to the control and nothing
 * is sent, and what the owner refuses is shown there too. Debug ports are not here, since they are read only.
 */
import { reactive, ref, watch } from "vue";
import { labelOf, textOf } from "./object-details.ts";
import { checkConfigValue, type ConfigRow } from "./configuration.ts";
import FieldControl from "./FieldControl.vue";

const { inputs, setInput } = defineProps<{
  inputs: readonly ConfigRow[];
  /** Sends one input. It fails with the owner's text when the owner refuses. */
  setInput: (name: string, value: unknown) => Promise<void>;
}>();

/** The value that the user has set, until the object has it too. A control shows it, so that it does not jump back in between. */
const drafts = reactive<Record<string, unknown>>({});
const failures = reactive<Record<string, string>>({});
/** The input that is being sent, so that no other is sent meanwhile. */
const sending = ref("");

/** A switch, a slider, a number and a choice are sent at once. A text is sent with its Set button, since it is typed in. */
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

/** The whole ID and the description of an input, which the label shows when it is pointed at. */
function tooltipOf(row: ConfigRow): string {
  return row.description ? `${row.name}: ${row.description}` : row.name;
}

/** What the input is now: the value that was asked for, or that nothing was asked yet. */
function nowOf(row: ConfigRow): string {
  return row.value === undefined ? "nothing asked yet" : textOf(row.value);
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
      <div class="heading">
        <label :for="`input-${row.name}`" class="name" :title="tooltipOf(row)">{{ labelOf(row.name) }}</label>
        <span class="now">{{ nowOf(row) }}</span>
      </div>
      <div class="entry">
        <FieldControl :id="`input-${row.name}`" :row="row" :label="labelOf(row.name)" :model-value="shownOf(row)" @update:model-value="(value) => changed(row, value)" />
        <button v-if="!sendsAtOnce(row)" type="button" :aria-label="`Set ${labelOf(row.name)}`" :disabled="drafts[row.name] === undefined || sending !== ''" @click="send(row)">Set</button>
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

.input {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  margin-bottom: 0.75rem;
}

.heading {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.6rem;
  justify-content: space-between;
}

.name {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.now {
  color: var(--f1-quiet);
  white-space: nowrap;
}

.entry {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.problem {
  color: var(--f1-bad);
}
</style>

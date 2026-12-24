<script setup lang="ts">
/**
 * The inputs of the selected object, one row each: what the input is now, and the control that sets it with its own button. Anybody may
 * set an input, not only an administrator. A value that does not fit its type is shown next to its control, and nothing is sent. What
 * the owner refuses is shown next to the control too. Debug ports are not here, since they are read only.
 */
import { reactive, ref } from "vue";
import { textOf } from "./object-details.ts";
import { checkConfigValue, type ConfigRow } from "./configuration.ts";
import FieldControl from "./FieldControl.vue";

const { inputs, setInput } = defineProps<{
  inputs: readonly ConfigRow[];
  /** Sends one input. It fails with the owner's text when the owner refuses. */
  setInput: (name: string, value: unknown) => Promise<void>;
}>();

const drafts = reactive<Record<string, unknown>>({});
const failures = reactive<Record<string, string>>({});
/** The input that is being sent, so that its button is not used twice. */
const sending = ref("");

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** What the input is now: the value that was asked for, or that nothing was asked yet. */
function nowOf(row: ConfigRow): string {
  return row.value === undefined ? "nothing asked yet" : textOf(row.value);
}

/** Sends an input with the value that was used. A value that does not fit is shown and not sent. */
async function send(row: ConfigRow) {
  delete failures[row.name];
  const problem = checkConfigValue(row, drafts[row.name]);
  if (problem) return (failures[row.name] = problem);
  sending.value = row.name;
  try {
    await setInput(row.name, drafts[row.name]);
    delete drafts[row.name];
  } catch (error) {
    failures[row.name] = messageOf(error);
  } finally {
    sending.value = "";
  }
}
</script>

<template>
  <section v-if="inputs.length > 0" aria-label="Inputs" class="inputs">
    <h3>Inputs</h3>
    <div v-for="row in inputs" :key="row.name" class="input">
      <div class="heading">
        <label :for="`input-${row.name}`" class="name">{{ row.name }}</label>
        <span class="now">{{ nowOf(row) }}</span>
      </div>
      <div class="entry">
        <FieldControl :id="`input-${row.name}`" :row="row" :model-value="drafts[row.name] !== undefined ? drafts[row.name] : row.value" @update:model-value="(value) => (drafts[row.name] = value)" />
        <button type="button" :aria-label="`Set ${row.name}`" :disabled="drafts[row.name] === undefined || sending !== ''" @click="send(row)">Set</button>
      </div>
      <span v-if="row.description" class="description">{{ row.description }}</span>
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
  gap: 0.2rem;
  margin-bottom: 0.7rem;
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
  gap: 0.5rem;
}

.description {
  color: var(--f1-quiet);
  font-size: 0.9em;
}

.problem {
  color: var(--error, #b00020);
}
</style>

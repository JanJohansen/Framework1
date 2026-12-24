<script setup lang="ts">
/**
 * The controls for setting the inputs of an object and running its calls. Anybody may use them, not only an administrator. An input
 * is set with its own button, and a call is run with the fields of its arguments. What the owner answers is shown next to the control:
 * the result of a call, or its error. A value that does not fit its type is shown next to its field, and nothing is sent.
 * Debug ports are not here, since they are read only.
 */
import { reactive, ref } from "vue";
import { textOf } from "./object-details.ts";
import { checkConfigValue, type ConfigRow } from "./configuration.ts";
import { givenOf, type CallPanel } from "./port-controls.ts";
import FieldControl from "./FieldControl.vue";

const { inputs, calls, setInput, runCall } = defineProps<{
  inputs: readonly ConfigRow[];
  calls: readonly CallPanel[];
  /** Sends one input. It fails with the owner's text when the owner refuses. */
  setInput: (name: string, value: unknown) => Promise<void>;
  /** Runs a call, and gives the owner's result. It fails with the owner's error. */
  runCall: (name: string, given: Record<string, unknown>) => Promise<unknown>;
}>();

const inputDrafts = reactive<Record<string, unknown>>({});
const inputFailures = reactive<Record<string, string>>({});
const callDrafts = reactive<Record<string, Record<string, unknown>>>({});
const callProblems = reactive<Record<string, Record<string, string>>>({});
const callOutcomes = reactive<Record<string, { result?: string; failure?: string }>>({});
const busy = ref("");

function draftsOf(name: string): Record<string, unknown> {
  return (callDrafts[name] ??= {});
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Sends an input with the value that was used. A value that does not fit is shown and not sent. */
async function sendInput(row: ConfigRow) {
  delete inputFailures[row.name];
  const problem = checkConfigValue(row, inputDrafts[row.name]);
  if (problem) return (inputFailures[row.name] = problem);
  busy.value = `input ${row.name}`;
  try {
    await setInput(row.name, inputDrafts[row.name]);
    delete inputDrafts[row.name];
  } catch (error) {
    inputFailures[row.name] = messageOf(error);
  } finally {
    busy.value = "";
  }
}

/** Runs a call with the arguments that were used. Missing or wrong ones are shown, and the call is not run. */
async function run(call: CallPanel) {
  const { given, problems } = givenOf(call.controls.rows, draftsOf(call.name), call.controls.optional);
  callProblems[call.name] = problems;
  if (Object.keys(problems).length > 0) return;
  busy.value = `call ${call.name}`;
  try {
    const result = await runCall(call.name, given);
    callOutcomes[call.name] = { result: textOf(result) };
  } catch (error) {
    callOutcomes[call.name] = { failure: messageOf(error) };
  } finally {
    busy.value = "";
  }
}
</script>

<template>
  <div class="port-controls">
    <section v-if="inputs.length > 0" aria-label="Set inputs" class="set-inputs">
      <h3>Set an input</h3>
      <div v-for="row in inputs" :key="row.name" class="control">
        <label :for="`input-${row.name}`">{{ row.name }}</label>
        <FieldControl :id="`input-${row.name}`" :row="row" :model-value="inputDrafts[row.name] !== undefined ? inputDrafts[row.name] : row.value" @update:model-value="(value) => (inputDrafts[row.name] = value)" />
        <button type="button" :disabled="inputDrafts[row.name] === undefined || busy !== ''" @click="sendInput(row)">Set {{ row.name }}</button>
        <span v-if="row.description" class="description">{{ row.description }}</span>
        <span v-if="inputFailures[row.name]" class="problem" role="alert">{{ inputFailures[row.name] }}</span>
      </div>
    </section>

    <section v-if="calls.length > 0" aria-label="Run a call" class="run-calls">
      <h3>Run a call</h3>
      <form v-for="call in calls" :key="call.name" class="call" @submit.prevent="run(call)">
        <h4>{{ call.name }}</h4>
        <p v-if="call.description" class="description">{{ call.description }}</p>
        <div v-for="row in call.controls.rows" :key="row.name" class="control">
          <label :for="`call-${call.name}-${row.name}`">{{ row.name }}<span v-if="call.controls.optional.includes(row.name)"> (optional)</span></label>
          <FieldControl
            :id="`call-${call.name}-${row.name}`"
            :row="row"
            :model-value="draftsOf(call.name)[row.name]"
            @update:model-value="(value) => (draftsOf(call.name)[row.name] = value)"
          />
          <span v-if="callProblems[call.name]?.[row.name]" class="problem" role="alert">{{ callProblems[call.name]![row.name] }}</span>
        </div>
        <p class="actions">
          <button type="submit" :disabled="busy !== ''">Run {{ call.name }}</button>
          <span v-if="callOutcomes[call.name]?.result !== undefined" role="status">Result: {{ callOutcomes[call.name]!.result }}</span>
          <span v-if="callOutcomes[call.name]?.failure" class="problem" role="alert">{{ callOutcomes[call.name]!.failure }}</span>
        </p>
      </form>
    </section>
  </div>
</template>

<style scoped>
.control {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.5rem;
  align-items: center;
  margin-bottom: 0.5rem;
}
.description {
  flex-basis: 100%;
  font-size: 0.9em;
}
.problem {
  flex-basis: 100%;
  color: var(--error, #b00020);
}
.call {
  margin-bottom: 1rem;
}
</style>

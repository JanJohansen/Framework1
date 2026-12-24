<script setup lang="ts">
/**
 * The calls of the selected object. Each call has a field for each argument and a button that runs it, and shows what the owner answers next
 * to it: the result, or the error. Anybody may run a call. Missing or wrong arguments are shown next to their field, and then the call is not run.
 */
import { reactive, ref } from "vue";
import { textOf } from "./object-details.ts";
import { givenOf, type CallPanel } from "./port-controls.ts";
import FieldControl from "./FieldControl.vue";

const { calls, runCall } = defineProps<{
  calls: readonly CallPanel[];
  /** Runs a call, and gives the owner's result. It fails with the owner's error. */
  runCall: (name: string, given: Record<string, unknown>) => Promise<unknown>;
}>();

const drafts = reactive<Record<string, Record<string, unknown>>>({});
const problems = reactive<Record<string, Record<string, string>>>({});
const outcomes = reactive<Record<string, { result?: string; failure?: string }>>({});
/** The call that is running, so that no other is started meanwhile. */
const running = ref("");

function draftsOf(name: string): Record<string, unknown> {
  return (drafts[name] ??= {});
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Runs a call with the arguments that were used. Missing or wrong ones are shown, and the call is not run. */
async function run(call: CallPanel) {
  const { given, problems: found } = givenOf(call.controls.rows, draftsOf(call.name), call.controls.optional);
  problems[call.name] = found;
  if (Object.keys(found).length > 0) return;
  running.value = call.name;
  try {
    const result = await runCall(call.name, given);
    outcomes[call.name] = { result: textOf(result) };
  } catch (error) {
    outcomes[call.name] = { failure: messageOf(error) };
  } finally {
    running.value = "";
  }
}
</script>

<template>
  <section v-if="calls.length > 0" aria-label="Calls" class="calls">
    <h3>Calls</h3>
    <form v-for="call in calls" :key="call.name" class="call" @submit.prevent="run(call)">
      <h4 class="name" :title="call.description ? `${call.name}: ${call.description}` : call.name">{{ call.label }}</h4>
      <div v-for="row in call.controls.rows" :key="row.name" class="control">
        <label :for="`call-${call.name}-${row.name}`" :title="row.description || undefined">{{ row.label }}<span v-if="call.controls.optional.includes(row.name)"> (optional)</span></label>
        <FieldControl :id="`call-${call.name}-${row.name}`" :row="row" :label="row.label" :disabled="!call.isPresent" :model-value="draftsOf(call.name)[row.name]" @update:model-value="(value) => (draftsOf(call.name)[row.name] = value)" />
        <span v-if="problems[call.name]?.[row.name]" class="problem" role="alert">{{ problems[call.name]![row.name] }}</span>
      </div>
      <p class="actions">
        <button type="submit" :aria-label="`Run ${call.label}`" :disabled="!call.isPresent || running !== ''">Run</button>
        <span v-if="outcomes[call.name]?.result !== undefined" role="status">Result: {{ outcomes[call.name]!.result }}</span>
        <span v-if="outcomes[call.name]?.failure" class="problem" role="alert">{{ outcomes[call.name]!.failure }}</span>
      </p>
    </form>
  </section>
</template>

<style scoped>
h3 {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  margin: 0 0 0.35rem;
  text-transform: uppercase;
}

h4 {
  font-size: inherit;
  font-weight: 600;
  margin: 0 0 0.3rem;
}

.call {
  margin-bottom: 0.75rem;
}

.control {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.5rem;
  margin-bottom: 0.5rem;
  position: relative;
}

.problem {
  color: var(--f1-bad);
  flex-basis: 100%;
}
</style>

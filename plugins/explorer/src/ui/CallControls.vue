<script setup lang="ts">
/**
 * The calls of the selected object. Each has its name with the button that runs it at the right edge, and below it a row for each argument
 * and what the owner has answered: the result, or the error. Anybody may run a call. Missing or wrong arguments are shown next to their field, and then the call is not run.
 */
import { reactive, ref } from "vue";
import { textOf } from "./object-details.ts";
import { givenOf, type CallPanel } from "./port-controls.ts";
import FieldControl from "./FieldControl.vue";
import PortRow from "./PortRow.vue";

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
  delete outcomes[call.name];
  running.value = call.name;
  try {
    const result = await runCall(call.name, given);
    // Many calls only do something, and have nothing to give back.
    outcomes[call.name] = { result: result === undefined || result === null ? "Done" : `Result: ${textOf(result)}` };
  } catch (error) {
    outcomes[call.name] = { failure: messageOf(error) };
  } finally {
    running.value = "";
  }
}
</script>

<template>
  <ul class="ports">
    <li v-for="call in calls" :key="call.name">
      <form @submit.prevent="run(call)">
        <PortRow :name="call.label" :description="call.description" :dimmed="!call.isPresent">
          <button type="submit" class="run" :aria-label="`Run ${call.label}`" :disabled="!call.isPresent || running !== ''">{{ running === call.name ? "Running …" : "Run" }}</button>
          <small v-if="!call.isPresent">not there right now</small>
          <template v-if="call.controls.rows.length > 0 || outcomes[call.name]" #below>
            <div v-for="row in call.controls.rows" :key="row.name" class="argument">
              <PortRow :name="row.label" :description="row.description">
                <template v-if="call.controls.optional.includes(row.name)" #after-name><small> optional</small></template>
                <FieldControl :id="`call-${call.name}-${row.name}`" :row="row" :label="row.label" :disabled="!call.isPresent" :model-value="draftsOf(call.name)[row.name]" @update:model-value="(value) => (draftsOf(call.name)[row.name] = value)" />
                <template v-if="problems[call.name]?.[row.name]" #below><p class="problem" role="alert">{{ problems[call.name]![row.name] }}</p></template>
              </PortRow>
            </div>
            <p v-if="outcomes[call.name]?.result !== undefined" class="result" role="status">{{ outcomes[call.name]!.result }}</p>
            <p v-if="outcomes[call.name]?.failure" class="problem" role="alert">{{ outcomes[call.name]!.failure }}</p>
          </template>
        </PortRow>
      </form>
    </li>
  </ul>
</template>

<style scoped>
.ports {
  list-style: none;
  margin: 0;
  padding: 0;
}

.run {
  background: var(--f1-raised);
  border-color: transparent;
  font-weight: 550;
  min-width: 5.5rem;
}

.run:hover:enabled {
  background: var(--f1-accent);
  color: var(--f1-on-accent);
}

/* The arguments belong to the call above them, so they are moved in and have no lines between them. */
.argument :deep(.port) {
  border-top: none;
  min-height: 2.6rem;
  padding-block: 0.15rem;
  padding-right: 0;
}

.argument :deep(.what) {
  color: var(--f1-quiet);
  font-weight: normal;
}

small {
  color: var(--f1-quiet);
  font-size: 0.75rem;
}

.result,
.problem {
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.problem {
  color: var(--f1-bad);
}
</style>

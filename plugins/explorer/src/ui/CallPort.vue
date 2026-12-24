<script setup lang="ts">
/**
 * One call of the selected object: its name with the button that runs it at the right edge, and below it a row for each argument
 * and what the owner has answered: the result, or the error. Anybody may run a call. Missing or wrong arguments are shown next to their
 * field, and then the call is not run.
 */
import { reactive, ref } from "vue";
import FieldControl from "./FieldControl.vue";
import { messageOf, textOf } from "./object-details.ts";
import { portInfoOf } from "./object-slots.ts";
import { givenOf, type CallPanel } from "./port-controls.ts";
import PortRow from "./PortRow.vue";
import { useShownObject } from "./use-shown-object.ts";

const { call } = defineProps<{ call: CallPanel }>();
const shown = useShownObject();

const drafts = reactive<Record<string, unknown>>({});
const problems = ref<Record<string, string>>({});
const outcome = ref<{ result?: string; failure?: string }>({});

/** Runs the call with the arguments that were used. Missing or wrong ones are shown, and the call is not run. */
async function run() {
  const { given, problems: found } = givenOf(call.controls.rows, drafts, call.controls.optional);
  problems.value = found;
  if (Object.keys(found).length > 0) return;
  outcome.value = {};
  shown.runningCall = call.name;
  try {
    const result = await shown.runCall(call.name, given);
    // Many calls only do something, and have nothing to give back.
    outcome.value = { result: result === undefined || result === null ? "Done" : `Result: ${textOf(result)}` };
  } catch (error) {
    outcome.value = { failure: messageOf(error) };
  } finally {
    shown.runningCall = "";
  }
}
</script>

<template>
  <form @submit.prevent="run">
    <PortRow :name="call.label" :description="call.description" :dimmed="!call.isPresent" :port="portInfoOf('call', call)">
      <button type="submit" class="run" :aria-label="`Run ${call.label}`" :disabled="!call.isPresent || shown.runningCall !== ''">{{ shown.runningCall === call.name ? "Running …" : "Run" }}</button>
      <small v-if="!call.isPresent">not there right now</small>
      <template v-if="call.controls.rows.length > 0 || outcome.result !== undefined || outcome.failure" #below>
        <div v-for="row in call.controls.rows" :key="row.name" class="argument">
          <PortRow :name="row.label" :description="row.description">
            <template v-if="call.controls.optional.includes(row.name)" #after-name><small> optional</small></template>
            <FieldControl :id="`call-${call.name}-${row.name}`" :row="row" :disabled="!call.isPresent" :model-value="drafts[row.name]" @update:model-value="(value) => (drafts[row.name] = value)" />
            <template v-if="problems[row.name]" #below><p class="problem" role="alert">{{ problems[row.name] }}</p></template>
          </PortRow>
        </div>
        <p v-if="outcome.result !== undefined" class="result" role="status">{{ outcome.result }}</p>
        <p v-if="outcome.failure" class="problem" role="alert">{{ outcome.failure }}</p>
      </template>
    </PortRow>
  </form>
</template>

<style scoped>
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

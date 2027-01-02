<script setup lang="ts">
/**
 * The cell of a call of the selected object: a field for each argument, the button that runs it after them, and below what the owner has
 * answered: the result, or the error. A call says which access level it needs. Missing or wrong arguments are shown at their field, and then the call is
 * not run.
 */
import { reactive, ref } from "vue";
import { ProgressText } from "@f1/sdk/vue";
import DescribedName from "./DescribedName.vue";
import FieldControl from "./FieldControl.vue";
import { messageOf, textOf } from "./object-details.ts";
import { givenOf, type CallPanel } from "./port-controls.ts";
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
  <div role="cell" class="call" :class="{ 'has-arguments': call.controls.rows.length > 0 }">
    <form class="arguments" @submit.prevent="run">
      <div v-for="row in call.controls.rows" :key="row.name" class="argument">
        <span class="title"><DescribedName :name="row.label" :description="row.description" /><template v-if="call.controls.optional.includes(row.name)">, optional</template></span>
        <FieldControl :id="`call-${call.name}-${row.name}`" :row="row" :disabled="!call.isPresent" :model-value="drafts[row.name]" @update:model-value="(value) => (drafts[row.name] = value)" />
        <p v-if="problems[row.name]" class="problem" role="alert">{{ problems[row.name] }}</p>
      </div>
      <!-- Enter in one of the fields runs the call too. -->
      <button :aria-label="`Run ${call.label}`" :disabled="!call.isPresent || !shown.mayCall(call.name) || shown.runningCall !== ''" :title="call.isPresent && !shown.mayCall(call.name) ? 'The role of this browser may not make this call' : undefined">Run</button>
      <ProgressText v-if="shown.runningCall === call.name" text="Running" />
      <small v-if="!call.isPresent">not there right now</small>
    </form>
    <p v-if="outcome.result !== undefined" class="result" role="status">{{ outcome.result }}</p>
    <p v-if="outcome.failure" class="problem" role="alert">{{ outcome.failure }}</p>
  </div>
</template>

<style scoped>
.arguments {
  align-items: start;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
}

/* The description of an argument is placed in it, see DescribedName. */
.argument {
  align-content: start;
  display: grid;
  flex: 1 1 10rem;
  gap: var(--f1-step);
  max-width: 15rem;
  min-width: 0;
  position: relative;
}

/* A number is short, and the button is right after it. */
.argument:has([type="number"]) {
  flex: 0 1 auto;
}

.title,
small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  line-height: 1.35;
}

/* Beside the fields, and not beside their names. */
.has-arguments button {
  margin-top: calc(var(--f1-text-small) * 1.35 + var(--f1-step));
}

.has-arguments small {
  align-self: end;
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

/* There is one below the other. */
@container object (max-width: 43.99rem) {
  .argument {
    flex-basis: 100%;
    max-width: none;
  }

  .has-arguments button {
    margin-top: 0;
  }
}
</style>

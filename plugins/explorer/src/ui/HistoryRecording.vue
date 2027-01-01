<script setup lang="ts">
/**
 * How an output is recorded, at the bottom of its history. An administrator can start and stop recording it, and delete what has been
 * recorded. How long it is kept follows from its type. Everybody else reads how it is. F1 checks the same thing before it changes anything.
 */
import { computed, ref } from "vue";
import { addressOfOutput, decisionText, recordingDecision, typeNamesFrom, type LiveObject, type RecordingChoices, type Subscription } from "@f1/sdk";
import { ProgressText, useF1 } from "@f1/sdk/vue";
import { keptText, notRecorded } from "./history.ts";
import { messageOf, type PortLine } from "./object-details.ts";
import { usePolicies } from "./use-policies.ts";

const { id, port, types, recording, choices, canChange } = defineProps<{
  /** The ID of the object. */
  id: string;
  port: Pick<PortLine, "name" | "label" | "recording">;
  /** The types of the object. */
  types: readonly string[];
  /** The policy that applies now, or `off`. */
  recording: string;
  /** What administrators have chosen for the object, by the address of a port in it, and `all` for the rest. */
  choices: RecordingChoices;
  canChange: boolean;
}>();
const emit = defineEmits<{ changed: []; showPolicy: [id: string] }>();

const f1 = useF1();
const described = f1.subscribe({ type: "type@1" }, ["recording"]) as unknown as Subscription<Record<string, Pick<LiveObject, "recording">>>;
const typeNames = typeNamesFrom(f1);
const { titleOf, agesOf } = usePolicies();
const ages = computed(() => agesOf(recording));

const choice = computed(() => choices[`outputs.${port.name}`]);
/** What applies when nothing is chosen for this output. An empty choice in the list stands for it. */
const otherwise = computed(() => {
  const { [`outputs.${port.name}`]: _, ...others } = choices;
  const ofTypes = types.map((type) => ({ type, choices: described.data?.[`type/${type}`]?.recording }));
  const decision = recordingDecision(port.name, { ofObject: others, ofTypes, suggested: port.recording });
  return decisionText(decision, typeNames.one(decision.type ?? ""));
});

const isAsking = ref(false);
const isBusy = ref(false);
const failure = ref("");

async function run(work: () => Promise<unknown>) {
  failure.value = "";
  isBusy.value = true;
  try {
    await work();
    emit("changed");
  } catch (error) {
    failure.value = messageOf(error);
  } finally {
    isBusy.value = false;
  }
}
const save = (isRecorded: boolean | null) => f1.patch(id, { recording: { [`outputs.${port.name}`]: isRecorded } });
const choose = (chosen: string) => run(() => save(chosen === "" ? null : chosen === "true"));
/** Without a choice, it is recorded as suggested, unless something else has been chosen for the whole object or for its types. */
const start = () =>
  run(async () => {
    if (choice.value === false) {
      await save(null);
      const { recording: now } = await f1.get(addressOfOutput(id, port.name) as `${string}:outputs.${string}`, { history: { entries: 1 } });
      if (now !== notRecorded) return;
    }
    await save(true);
  });
async function remove() {
  await run(() => f1.call("f1/history:calls.delete", { target: addressOfOutput(id, port.name) }));
  isAsking.value = false;
}
</script>

<template>
  <footer>
    <div v-if="recording === notRecorded" class="row">
      <span>This is not recorded.</span>
      <button v-if="canChange" type="button" class="primary" :disabled="isBusy" @click="start">Start recording</button>
      <small v-else>An administrator can start it.</small>
    </div>
    <div class="row">
      <label v-if="canChange && recording !== notRecorded">
        Recording
        <select :value="String(choice ?? '')" :disabled="isBusy" @change="choose(($event.target as HTMLSelectElement).value)">
          <option value="">{{ otherwise }}</option>
          <option value="true">Recorded</option>
          <option value="false">Not recorded</option>
        </select>
      </label>
      <span v-else-if="recording !== notRecorded">Recorded, and kept as {{ titleOf(recording) }}</span>
      <template v-if="canChange">
        <button v-if="!isAsking" type="button" class="delete" @click="isAsking = true">Delete history …</button>
        <span v-else class="asking" role="group" aria-label="Delete history">
          Delete everything that is recorded of {{ port.label }}? It cannot be brought back.
          <button type="button" class="yes" :disabled="isBusy" @click="remove">Delete it</button>
          <ProgressText v-if="isBusy" text="Deleting" />
          <button type="button" @click="isAsking = false">Keep it</button>
        </span>
      </template>
    </div>
    <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
    <p v-if="ages" class="kept"><template v-if="canChange">Kept as {{ titleOf(recording) }}. </template>{{ keptText(ages) }}. <button v-if="canChange" type="button" class="link" @click="emit('showPolicy', `policy/${recording}`)">Change the retention policy</button></p>
  </footer>
</template>

<style scoped>
footer {
  border-top: 1px solid var(--f1-line);
  display: grid;
  gap: calc(var(--f1-step) * 2);
  margin-top: calc(var(--f1-step) * 4);
  padding-top: calc(var(--f1-step) * 3.5);
}

.row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
}

label {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-step) calc(var(--f1-step) * 2.5);
}

.delete {
  margin-left: auto;
}

.asking {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2);
}

.yes {
  border-color: var(--f1-bad);
  color: var(--f1-bad);
}

small,
.kept {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

p {
  margin: 0;
}

.link {
  background: none;
  border: none;
  color: var(--f1-accent);
  min-height: 0;
  padding: 0;
  text-align: left;
}

.failure {
  color: var(--f1-bad);
}

/* Large enough for a finger. */
@media (max-width: 700px), (pointer: coarse) {
  .link {
    min-height: var(--f1-control);
  }
}
</style>

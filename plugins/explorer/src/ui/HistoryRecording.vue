<script setup lang="ts">
/**
 * How an output is recorded, at the bottom of its history. An administrator can start recording it, choose another policy, stop, and delete what has been
 * recorded. Everybody else reads how it is. F1 checks the same thing before it changes anything.
 */
import { computed, ref } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { fittingPolicy, keptText, type HistoryForm, type PolicyAges } from "./history.ts";
import { messageOf, type PortLine } from "./object-details.ts";

const { id, port, form, recording, choices, canChange } = defineProps<{
  /** The ID of the object. */
  id: string;
  port: Pick<PortLine, "name" | "label" | "recording">;
  form: HistoryForm;
  /** The policy that applies now, or `off`. */
  recording: string;
  /** What administrators have chosen for the object, by the address of a port in it, and `all` for the rest. */
  choices: Readonly<Record<string, string>>;
  canChange: boolean;
}>();
const emit = defineEmits<{ changed: []; showPolicy: [id: string] }>();

const f1 = useF1();
const policies = f1.subscribe({ type: "recording-policy@1" }, ["config"]) as unknown as Subscription<Record<string, LiveObject>>;
/** By the name that a definition and a choice use, such as `on-off` for `policy/on-off`. */
const policyNames = computed(() => Object.keys(policies.data ?? {}).map((policyId) => policyId.slice("policy/".length)));
const policyOf = (name: string) => policies.data?.[`policy/${name}`];
const titleOf = (name: string) => (name === "off" ? "Not recorded" : (policyOf(name)?.name ?? name));
const ages = computed(() => policyOf(recording)?.config as unknown as PolicyAges | undefined);

const choice = computed(() => choices[`outputs.${port.name}`]);
/** What applies when nothing is chosen for this output. An empty choice in the list stands for it. */
const otherwise = computed(() => {
  if (choices.all !== undefined) return `As the rest of the object: ${titleOf(choices.all)}`;
  return port.recording === undefined ? "As the plugin suggests: Not recorded" : `As the plugin suggests: ${titleOf(port.recording)}`;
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
const choose = (policy: string) => run(() => f1.patch(id, { recording: { [`outputs.${port.name}`]: policy || null } }));
function start() {
  // Without a choice, it is recorded as suggested, unless something else has been chosen for the whole object.
  return choose(port.recording !== undefined && choices.all === undefined ? "" : fittingPolicy(port.recording, form));
}
async function remove() {
  await run(() => f1.call("f1/history:calls.delete", { target: `${id}:outputs.${port.name}` }));
  isAsking.value = false;
}
</script>

<template>
  <footer>
    <div v-if="recording === 'off'" class="row">
      <span>This is not recorded.</span>
      <button v-if="canChange" type="button" class="primary" :disabled="isBusy" @click="start">Start recording</button>
      <small v-else>An administrator can start it.</small>
    </div>
    <div class="row">
      <label v-if="canChange && recording !== 'off'">
        Recorded as
        <select :value="choice ?? ''" :disabled="isBusy" @change="choose(($event.target as HTMLSelectElement).value)">
          <option value="">{{ otherwise }}</option>
          <option v-for="name in policyNames" :key="name" :value="name">{{ titleOf(name) }}</option>
          <option value="off">Not recorded</option>
        </select>
      </label>
      <span v-else-if="recording !== 'off'">Recorded as {{ titleOf(recording) }}</span>
      <template v-if="canChange">
        <button v-if="!isAsking" type="button" class="delete" @click="isAsking = true">Delete history …</button>
        <span v-else class="asking" role="group" aria-label="Delete history">
          Delete everything that is recorded of {{ port.label }}? It cannot be brought back.
          <button type="button" class="yes" :disabled="isBusy" @click="remove">Delete it</button>
          <button type="button" @click="isAsking = false">Keep it</button>
        </span>
      </template>
    </div>
    <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
    <p v-if="ages" class="kept">{{ keptText(ages) }}. <button v-if="canChange" type="button" class="link" @click="emit('showPolicy', `policy/${recording}`)">Change it for everything that is recorded so</button></p>
  </footer>
</template>

<style scoped>
footer {
  border-top: 1px solid var(--f1-line);
  display: grid;
  gap: 0.5rem;
  margin-top: 1rem;
  padding-top: 0.85rem;
}

.row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
}

label {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.6rem;
}

.delete {
  margin-left: auto;
}

.asking {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.yes {
  border-color: var(--f1-bad);
  color: var(--f1-bad);
}

small,
.kept {
  color: var(--f1-quiet);
  font-size: 0.8rem;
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

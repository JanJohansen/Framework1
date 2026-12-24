<script setup lang="ts">
/**
 * How everything on an object is recorded, or on all objects with a type when the object is one. Below it are the outputs that have a choice of their own, which
 * comes before it. Such a choice is made in the history of the output, and can be taken away here. Only an administrator can change anything.
 */
import { computed, ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { notRecorded } from "./history.ts";
import { messageOf } from "./object-details.ts";
import PortRow from "./PortRow.vue";
import { usePolicies } from "./use-policies.ts";

const { id, choices, labelOf, canChange } = defineProps<{
  /** The ID of the object or of the type. */
  id: string;
  /** What administrators have chosen: by the address of a port in it, and `all` for the rest. */
  choices: Readonly<Record<string, string>>;
  /** What the user calls an output. */
  labelOf: (output: string) => string;
  canChange: boolean;
}>();

const f1 = useF1();
const { names, titleOf } = usePolicies();
const isType = computed(() => id.startsWith("type/"));
const title = computed(() => (isType.value ? "Everything with this type" : "Everything on this object"));
const otherwise = computed(() => (isType.value ? "As the plugins suggest" : "As its types and its plugin say"));
const ofPorts = computed(() => Object.entries(choices).flatMap(([port, policy]) => (port === "all" ? [] : [{ port, policy, label: labelOf(port.slice("outputs.".length)) }])));

const failure = ref("");
const isBusy = ref(false);
/** `null` takes the choice away. */
async function choose(port: string, policy: string | null) {
  failure.value = "";
  isBusy.value = true;
  try {
    await f1.patch(id, { recording: { [port]: policy } });
  } catch (error) {
    failure.value = messageOf(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <PortRow :name="title">
    <select v-if="canChange" :aria-label="title" :value="choices.all ?? ''" :disabled="isBusy" @change="choose('all', ($event.target as HTMLSelectElement).value || null)">
      <option value="">{{ otherwise }}</option>
      <option v-for="name in names" :key="name" :value="name">{{ titleOf(name) }}</option>
      <option :value="notRecorded">Not recorded</option>
    </select>
    <template v-else>{{ choices.all === undefined ? otherwise : titleOf(choices.all) }}</template>
  </PortRow>
  <PortRow v-for="{ port, policy, label } in ofPorts" :key="port" :name="label" description="This output has a choice of its own, which comes first">
    <span class="own">{{ titleOf(policy) }}<button v-if="canChange" type="button" class="quiet" :aria-label="`Remove the choice for ${label}`" title="Remove" :disabled="isBusy" @click="choose(port, null)">×</button></span>
  </PortRow>
  <p v-if="failure" role="alert">{{ failure }}</p>
</template>

<style scoped>
select {
  max-width: 100%;
}

.own {
  align-items: center;
  display: flex;
  gap: 0.25rem;
}

p {
  color: var(--f1-bad);
  margin: 0;
  padding: 0.5rem 1rem;
}
</style>

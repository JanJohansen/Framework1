<script setup lang="ts">
/** An object that is open in the list: whether each of its outputs is recorded and who has decided it, how much room it takes, and what an administrator can do about it. */
import { computed, ref, watch } from "vue";
import { ObjectProperties } from "@f1/explorer-sdk";
import { decisionText, notRecorded, recordingDecision, sizeText, typeNamesFrom, type LiveObject, type RecordedOutput, type RecordingChoices, type Subscription } from "@f1/sdk";
import { useF1, useIsOffered, useOpenView } from "@f1/sdk/vue";
import type { OutputPlace } from "./address.ts";
import { roomOf, type HistoryObject } from "./overview.ts";
import RecordingChoice from "./RecordingChoice.vue";
import type { Descriptions } from "./use-descriptions.ts";
import { useChoosing } from "./use-choosing.ts";
import type { Policies } from "./use-home.ts";

const { object, policies, descriptions } = defineProps<{ object: HistoryObject; policies: Policies; descriptions: Descriptions; canChange: boolean }>();
const emit = defineEmits<{ browse: [output: OutputPlace] }>();

const f1 = useF1();
const live = f1.subscribe(object.id) as Subscription<LiveObject | undefined>;
const types = f1.subscribe({ type: "type@1" }, ["recording"]) as unknown as Subscription<Record<string, Pick<LiveObject, "recording">>>;
const choices = computed<RecordingChoices>(() => live.data?.recording ?? {});
const typeNames = typeNamesFrom(f1);
const { choose, remove, failure, isBusy } = useChoosing();
const openView = useOpenView();
const isInExplorer = useIsOffered(ObjectProperties);
const isAsking = ref(false);
watch(() => object.id, descriptions.ask, { immediate: true });

const lines = computed(() => {
  const recorded = new Map(object.outputs.map((line): [string, RecordedOutput] => [line.output, line]));
  const described = Object.keys(descriptions.of(object.id)?.outputs ?? {});
  // An output that nobody has described can be recorded too. Debug ports cannot, and errors are seen in the object itself.
  const names = [...new Set([...described, ...Object.keys(live.data?.outputs ?? {}).filter((name) => name !== "error"), ...recorded.keys()])].filter((name) => !name.startsWith("_"));
  return names.map((name) => {
    const { label } = descriptions.factsOf(object.id, name);
    const line = recorded.get(name);
    return { name, label, description: descriptions.of(object.id)?.outputs[name]?.description, line, policy: line?.policy ?? notRecorded };
  });
});
/** What applies when nothing is chosen for the output itself, and who has decided that. */
function otherwiseFor(name: string): string {
  const { [`outputs.${name}`]: _, ...others } = choices.value;
  const ofTypes = (live.data?.type ?? []).map((type) => ({ type, choices: types.data?.[`type/${type}`]?.recording }));
  const decision = recordingDecision(name, { ofObject: others, ofTypes, suggested: descriptions.of(object.id)?.outputs[name]?.recording });
  return decisionText(decision, typeNames.one(decision.type ?? ""));
}
const inTheEnd = ({ policy, expectedBytes }: RecordedOutput) => (policy === notRecorded ? "nothing" : expectedBytes === undefined ? undefined : sizeText(expectedBytes));

async function removeAll() {
  await remove(object.id);
  isAsking.value = false;
}
</script>

<template>
  <div class="opened">
    <div class="whole">
      <template v-if="object.isGone">The object is gone, and its history is deleted by itself when it is old enough.</template>
      <label v-else>Everything on this object <RecordingChoice :label="`Everything on ${object.name}`" :chosen="choices.all" otherwise="Each output by itself" :can-change="canChange" :is-busy="isBusy" @choose="(isRecorded) => choose(object.id, 'all', isRecorded)" /></label>
      <button v-if="!object.isGone && isInExplorer" type="button" class="quiet" @click="openView('explorer', object.id)">Show in the Explorer</button>
    </div>
    <p v-if="!live.data && !object.isGone">Loading …</p>
    <ul v-else :aria-label="`Outputs of ${object.name}`">
      <li v-for="{ name, label, description, line, policy } in lines" :key="name" :data-output="name">
        <span class="what" :title="description">{{ label }}</span>
        <span class="how">
          <template v-if="object.isGone">Not recorded</template>
          <RecordingChoice v-else :label="`Recording of ${label}`" :chosen="choices[`outputs.${name}`]" :otherwise="otherwiseFor(name)" :can-change="canChange" :is-busy="isBusy" @choose="(chosen) => choose(object.id, `outputs.${name}`, chosen)" />
          <small v-if="policy !== notRecorded">Kept as {{ policies.titleOf(policy) }}</small>
        </span>
        <span class="size" :title="line && `${line.entries} ${line.entries === 1 ? 'entry' : 'entries'}`">{{ line ? sizeText(line.bytes) : "" }}<small v-if="line && inTheEnd(line)">In the end: {{ inTheEnd(line) }}</small></span>
        <button v-if="line" type="button" :aria-label="`Browse ${label}`" @click="emit('browse', { object: object.id, output: name })">Browse</button>
        <span v-else />
      </li>
    </ul>
    <p v-if="failure" class="failure" role="alert">{{ failure }}</p>
    <div v-if="canChange && roomOf(object.outputs).bytes > 0" class="delete">
      <button v-if="!isAsking" type="button" @click="isAsking = true">Delete its history …</button>
      <template v-else>
        Delete everything that is recorded of {{ object.name }}? It cannot be brought back.
        <button type="button" class="danger" :disabled="isBusy" @click="removeAll">Delete it</button>
        <button type="button" @click="isAsking = false">Keep it</button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.opened {
  background: var(--f1-surface);
  border-radius: var(--f1-radius);
  display: grid;
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr);
  margin: var(--f1-step) 0 calc(var(--f1-step) * 3);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.whole,
.delete {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
}

.whole {
  justify-content: space-between;
}

label {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-step) calc(var(--f1-step) * 3);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: grid;
  gap: var(--f1-step) calc(var(--f1-step) * 4);
  grid-template-columns: minmax(6rem, 1fr) minmax(0, 17rem) 9rem 5.5rem;
  min-height: 3rem;
  padding-block: calc(var(--f1-step) * 1.5);
}

.what {
  font-weight: 550;
  overflow-wrap: anywhere;
}

.size {
  display: grid;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

p {
  margin: 0;
}

.failure {
  color: var(--f1-bad);
}

@media (max-width: 700px) {
  .opened {
    margin-inline: calc(var(--f1-step) * -1.5);
    padding-inline: calc(var(--f1-step) * 2.5);
  }

  li {
    grid-template-columns: minmax(0, 1fr) auto;
    padding-block: calc(var(--f1-step) * 2);
  }

  .size {
    text-align: left;
  }

  .how {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}
</style>

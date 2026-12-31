<script setup lang="ts">
/** What applies to everything that is recorded: how much room it takes, who decides, how long it is kept, whole types, and what is fetched from before. */
import { computed } from "vue";
import { sizeText, type LiveObject, type Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import EarlierHistory from "./EarlierHistory.vue";
import { inTheEnd, roomOf, type HistoryObject } from "./overview.ts";
import PolicyList from "./PolicyList.vue";
import TypeList from "./TypeList.vue";
import type { Descriptions } from "./use-descriptions.ts";
import { usePolicies } from "./use-home.ts";

const { objects } = defineProps<{ objects: readonly HistoryObject[]; isLoaded: boolean; canChange: boolean; descriptions: Descriptions }>();

const policies = usePolicies();
const status = useF1().subscribe("f1/history") as Subscription<LiveObject | undefined>;
const errors = computed(() => (status.data?.outputs?.error?.value as string[] | undefined) ?? []);
const outputs = computed(() => objects.flatMap((object) => object.outputs));
const whole = computed(() => roomOf(outputs.value));
</script>

<template>
  <div class="policies">
    <p v-if="!isLoaded">Loading …</p>
    <template v-else>
      <p v-for="error in errors" :key="error" class="error" role="alert">{{ error }}</p>
      <dl class="amounts" aria-label="How much room it takes">
        <div><dt>Recorded</dt><dd>{{ whole.recorded }} <small>outputs</small></dd></div>
        <div><dt>Takes now</dt><dd>{{ sizeText(whole.bytes) }}</dd></div>
        <div v-if="inTheEnd(whole)"><dt>In the end about</dt><dd>{{ inTheEnd(whole) }}</dd></div>
      </dl>
      <p class="help">
        “In the end” is when everything has been recorded for as long as its policy keeps it, if it goes on changing as often as until now.
        <template v-if="whole.unknown > 0">For {{ whole.unknown }} of the outputs it is not known yet, since they have no history of an hour.</template>
      </p>
      <PolicyList :policies="policies" :outputs="outputs" :can-change="canChange" />
      <EarlierHistory :status="status.data" :objects="objects" :descriptions="descriptions" :can-change="canChange" />
      <section class="card" aria-label="Who decides">
        <h2 class="card-heading">Who decides</h2>
        <dl class="rules">
          <dt>What is recorded</dt>
          <dd>A plugin suggests which of its outputs are worth recording. {{ canChange ? "As an administrator, you" : "An administrator" }} can choose otherwise for a whole type below, and for an object or one output under Recording. The most specific choice counts: the output, then the object, then the type, and then what the plugin suggests.</dd>
          <dt>How long it is kept</dt>
          <dd>That follows from the type of value, and cannot be chosen for each. The policies above have the ages.</dd>
        </dl>
      </section>
      <TypeList :objects="objects" :can-change="canChange" />
    </template>
  </div>
</template>

<style scoped>
.policies {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr);
  margin: 0 auto;
  max-width: 68rem;
}

p,
dl,
dd {
  margin: 0;
}

.error {
  color: var(--f1-bad);
}

.amounts {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 10);
}

dt {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
}

.amounts dd {
  font-size: var(--f1-text-title);
  font-weight: 650;
}

.rules {
  display: grid;
  gap: calc(var(--f1-step) * 2) calc(var(--f1-step) * 5);
  grid-template-columns: max-content minmax(0, 1fr);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.rules dt {
  font-size: inherit;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  font-weight: normal;
}

.help {
  color: var(--f1-quiet);
  margin-top: calc(var(--f1-step) * -2);
}

@media (max-width: 700px) {
  .rules {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

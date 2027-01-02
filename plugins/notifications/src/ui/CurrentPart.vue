<script setup lang="ts">
/** The current notifications. Closing one here closes it on every page. */
import { computed, reactive } from "vue";
import { isForRole, isHigher, severityOf, momentText, notification } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import SeverityMark from "./SeverityMark.vue";

const { role } = defineProps<{ /** The ID of the role of this browser, once it is known. */ role: string | undefined }>();
const f1 = useF1();
const found = f1.subscribe({ type: notification }, ["outputs"]);

interface Shown {
  readonly id: string;
  readonly title: string;
  readonly text?: string;
  readonly level: string;
  readonly to: readonly string[];
  readonly sourceName: string;
  readonly about?: string;
  readonly leadsTo?: string;
  readonly startedAt: number;
  readonly endedAt?: number;
}
const current = computed(() =>
  Object.values(found.data)
    .map(({ id, outputs }) => ({ id, ...Object.fromEntries(Object.entries(outputs).map(([name, output]) => [name, output?.value])) }) as unknown as Shown)
    .filter(({ to }) => role !== undefined && isForRole(to ?? [], role))
    .sort((first, second) => Number(isHigher(second.level, first.level)) - Number(isHigher(first.level, second.level)) || second.startedAt - first.startedAt),
);

const refusals = reactive<Record<string, string>>({});
async function close(id: string) {
  delete refusals[id];
  await f1.call("f1/notifications:calls.close", { id }).catch((error: Error) => (refusals[id] = error.message));
}
const closeAll = () => Promise.all(current.value.filter(({ level }) => !severityOf(level).mustBeAcknowledged).map(({ id }) => close(id)));
const canCloseAll = computed(() => current.value.filter(({ level }) => !severityOf(level).mustBeAcknowledged).length > 1);
</script>

<template>
  <section class="card" aria-label="Current notifications">
    <h2 class="card-heading">Current notifications</h2>
    <p v-if="current.length === 0">No current notifications. What needs you is shown here until it is over.</p>
    <ul>
      <li v-for="each in current" :key="each.id">
        <SeverityMark :severity="each.level" />
        <div class="what">
          <a v-if="each.leadsTo" :href="each.leadsTo"><strong>{{ each.title }}</strong></a>
          <strong v-else>{{ each.title }}</strong>
          <p v-if="each.text" class="text">{{ each.text }}</p>
          <small>{{ each.sourceName }}, since {{ momentText(each.startedAt) }}<template v-if="each.endedAt">, ended {{ momentText(each.endedAt) }}</template></small>
          <p v-if="refusals[each.id]" class="refusal" role="alert">{{ refusals[each.id] }}</p>
        </div>
        <button type="button" @click="close(each.id)">{{ severityOf(each.level).mustBeAcknowledged ? "Acknowledge" : "Close" }}</button>
      </li>
    </ul>
    <p v-if="canCloseAll"><button type="button" @click="closeAll">Close all but alarms</button></p>
  </section>
</template>

<style scoped src="./list.css"></style>

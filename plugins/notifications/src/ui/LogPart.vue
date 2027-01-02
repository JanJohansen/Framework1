<script setup lang="ts">
/** The notification log, which F1 keeps for 90 days. It is read again each time that a notification is not current any more. */
import { ref, watch } from "vue";
import { momentText, notification, type LoggedNotification } from "@f1/sdk";
import { ProgressText, useF1 } from "@f1/sdk/vue";
import SeverityMark from "./SeverityMark.vue";

const f1 = useF1();
const current = f1.subscribe({ type: notification });
const logged = ref<readonly LoggedNotification[]>();
const problem = ref("");

/** So many more are asked for each time. */
const step = 100;
const most = ref(step);
async function read() {
  try {
    logged.value = (await f1.call("f1/notifications:calls.log", { most: most.value })) as LoggedNotification[];
    problem.value = "";
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  }
}
watch([() => current.data, most, () => f1.connection], read, { immediate: true });

/** When it was over, in words. */
function endOf({ endedAt, closedAt, closedBy, isOngoing }: LoggedNotification): string {
  const closed = closedAt === undefined ? [] : [`closed ${momentText(closedAt)} by ${closedBy}`];
  return [...(endedAt === undefined ? [] : [`ended ${momentText(endedAt)}`]), ...closed, ...(isOngoing ? ["still active"] : [])].join(", ");
}
</script>

<template>
  <section class="card" aria-label="Notification log">
    <h2 class="card-heading">Notification log</h2>
    <p v-if="problem" class="refusal" role="alert">{{ problem }}</p>
    <p v-else-if="!logged"><ProgressText text="Loading" /></p>
    <p v-else-if="logged.length === 0">The log is empty. Every notification is kept here, also after it is closed.</p>
    <ul v-if="logged">
      <li v-for="each in logged" :key="each.id">
        <SeverityMark :severity="each.level" />
        <div class="what">
          <strong>{{ each.title }}</strong>
          <p v-if="each.text" class="text">{{ each.text }}</p>
          <small>{{ each.sourceName }}, {{ momentText(each.startedAt) }}<template v-if="endOf(each)">, {{ endOf(each) }}</template></small>
        </div>
      </li>
    </ul>
    <p v-if="logged && logged.length === most"><button type="button" @click="most += step">Show more</button></p>
  </section>
</template>

<style scoped src="./list.css"></style>

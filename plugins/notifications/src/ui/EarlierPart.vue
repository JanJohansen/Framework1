<script setup lang="ts">
/** What people were told. F1 keeps it for 90 days. It is asked for again each time that something is not current any more. */
import { ref, watch } from "vue";
import { momentText, notification, type EarlierNotification } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import LevelMark from "./LevelMark.vue";

const f1 = useF1();
const current = f1.subscribe({ type: notification });
const earlier = ref<readonly EarlierNotification[]>();
const problem = ref("");

/** So many more are asked for each time. */
const step = 100;
const most = ref(step);
async function read() {
  try {
    earlier.value = (await f1.call("f1/notifications:calls.earlier", { most: most.value })) as EarlierNotification[];
    problem.value = "";
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  }
}
watch([() => current.data, most, () => f1.connection], read, { immediate: true });

/** When it was over, in words. */
function endOf({ endedAt, closedAt, closedBy, isOngoing }: EarlierNotification): string {
  const closed = closedAt === undefined ? [] : [`closed ${momentText(closedAt)} by ${closedBy}`];
  return [...(endedAt === undefined ? [] : [`over ${momentText(endedAt)}`]), ...closed, ...(isOngoing ? ["still going on"] : [])].join(", ");
}
</script>

<template>
  <section class="card" aria-label="Earlier">
    <h2 class="card-heading">Earlier</h2>
    <p v-if="problem" class="refusal" role="alert">{{ problem }}</p>
    <p v-else-if="!earlier">Loading …</p>
    <p v-else-if="earlier.length === 0">There are none from the last 90 days.</p>
    <ul v-if="earlier">
      <li v-for="each in earlier" :key="each.id">
        <LevelMark :level="each.level" />
        <div class="what">
          <strong>{{ each.title }}</strong>
          <p v-if="each.text" class="text">{{ each.text }}</p>
          <small>{{ each.sourceName }}, {{ momentText(each.startedAt) }}<template v-if="endOf(each)">, {{ endOf(each) }}</template></small>
        </div>
      </li>
    </ul>
    <p v-if="earlier && earlier.length === most"><button type="button" @click="most += step">Show more</button></p>
  </section>
</template>

<style scoped src="./list.css"></style>

<script setup lang="ts">
/** What is new in F1, for an administrator, with `showsVersion` also which version runs and the button that restarts F1 with it. The open page has the version that runs, since it loads itself again when there is another, or says that it has to be. */
import { computed, ref } from "vue";
import { appFrom, type LiveObject, type Subscription } from "@f1/sdk";
import { useF1, useViewPath } from "@f1/sdk/vue";

defineProps<{ canChange: boolean; showsVersion?: boolean }>();
const f1 = useF1();
const changePath = useViewPath();
const app = appFrom(f1);
const update = f1.subscribe("f1/update") as Subscription<LiveObject | undefined>;
const valueOf = (name: string) => update.data?.outputs?.[name]?.value;
/** As much of the ID of the commit as Git and GitHub show. */
const commit = computed(() => (valueOf("version") as string | undefined)?.slice(0, 7));
const news = computed(() => (valueOf("news") ?? []) as readonly string[]);
const problems = computed(() => (valueOf("error") ?? []) as readonly string[]);
/** Why F1 cannot be restarted now. */
const obstacle = computed(() => {
  if (f1.connection !== "connected") return `There is no connection to ${app.title}.`;
  if (valueOf("hasUnfinished") === true) return `Files that belong to ${app.title} are being changed right now. It can be restarted when they are committed.`;
  return undefined;
});

/** Why the latest call was refused. */
const refusal = ref("");
async function restart() {
  refusal.value = "";
  try {
    await f1.call("f1/update:calls.update", {});
  } catch (error) {
    refusal.value = error instanceof Error ? error.message : String(error);
  }
}
</script>

<template>
  <section v-if="news.length > 0" class="card" aria-label="New version">
    <h2 class="card-heading">There is a new version of {{ app.title }}</h2>
    <div class="inside">
      <ul>
        <li v-for="(line, index) in news" :key="index">{{ line }}</li>
      </ul>
      <p v-for="problem in problems" :key="problem" class="problem" role="alert">{{ problem }}</p>
      <p v-if="refusal" class="problem" role="alert">{{ refusal }}</p>
      <p v-if="valueOf('isUpdating') === true" role="status">The new version is being prepared. {{ app.title }} restarts by itself when it is ready.</p>
      <template v-else-if="canChange || obstacle">
        <p v-if="obstacle" class="obstacle">{{ obstacle }}</p>
        <p v-else>Flows and plugins stop for a few seconds. Open pages load themselves again.</p>
        <button type="button" class="primary" :disabled="!canChange || obstacle !== undefined" @click="restart">Restart with the new version</button>
      </template>
      <p class="log"><button type="button" class="quiet" @click="changePath('log')">Show the log</button></p>
    </div>
  </section>
  <section v-if="showsVersion" class="card" aria-label="Version">
    <h2 class="card-heading">Version</h2>
    <div class="inside">
      <!-- There is none during development. -->
      <p v-if="!commit">{{ app.title }} runs straight from files that are being worked on, so it has no version.</p>
      <template v-else>
        <p>{{ app.title }} runs version <strong>{{ valueOf("release") ?? "without a name" }}</strong> <small>{{ commit }}</small></p>
        <p v-if="news.length === 0">It is the newest that is on this computer.</p>
      </template>
    </div>
  </section>
</template>

<style scoped>
section {
  margin: 0 auto calc(var(--f1-step) * 4);
  max-width: 60rem;
}

.inside {
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

ul {
  margin: 0 0 calc(var(--f1-step) * 3);
  overflow-wrap: anywhere;
  padding-left: calc(var(--f1-step) * 5);
}

.problem {
  color: var(--f1-bad);
}

.obstacle {
  color: var(--f1-warning);
}

p {
  color: var(--f1-quiet);
  margin: 0 0 calc(var(--f1-step) * 3);
}

.log {
  margin-top: calc(var(--f1-step) * 2);
}

.inside > :last-child {
  margin-bottom: 0;
}

strong {
  color: var(--f1-text);
  font-variant-numeric: tabular-nums;
}
</style>

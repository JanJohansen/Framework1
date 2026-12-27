<script setup lang="ts">
/** The mark in the top bar that there is a new version of F1. Only an administrator sees it, reads there what is new, and restarts F1 with it. */
import { computed, ref } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import ToolButton from "./ToolButton.vue";

const f1 = useF1();
const update = f1.subscribe("f1/update") as Subscription<LiveObject | undefined>;
const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;

const valueOf = (name: string) => update.data?.outputs?.[name]?.value;
const news = computed(() => (valueOf("news") ?? []) as readonly string[]);
const problems = computed(() => (valueOf("error") ?? []) as readonly string[]);
const isUpdating = computed(() => valueOf("isUpdating") === true);
const isShown = computed(() => news.value.length > 0 && me.data?.outputs?.administrator?.value === true);
/** Why F1 cannot be restarted now. */
const obstacle = computed(() => {
  if (f1.connection !== "connected") return "There is no connection to Framework1.";
  if (valueOf("hasUnfinished") === true) return "Files that belong to Framework1 are being changed right now. It can be restarted when they are committed.";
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
  <ToolButton v-if="isShown" title="New version of Framework1" class="new-version">
    <template #icon>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.500 20h11a1.5 1.5 0 0 0 1.5-1.5V14" /></svg>
      <span class="text">New version</span>
    </template>
    <div class="content">
      <h2>There is a new version of Framework1</h2>
      <ul>
        <li v-for="(line, index) in news" :key="index">{{ line }}</li>
      </ul>
      <p v-for="problem in problems" :key="problem" class="problem" role="alert">{{ problem }}</p>
      <p v-if="refusal" class="problem" role="alert">{{ refusal }}</p>
      <p v-if="isUpdating" role="status">The new version is being prepared. Framework1 restarts by itself when it is ready.</p>
      <template v-else>
        <p v-if="obstacle" class="obstacle">{{ obstacle }}</p>
        <p v-else>Flows and plugins stop for a few seconds. Open pages load themselves again.</p>
        <button type="button" class="primary" :disabled="obstacle !== undefined" @click="restart">Restart with the new version</button>
      </template>
    </div>
  </ToolButton>
</template>

<style scoped>
/* Red in dark and in light, so that nobody overlooks it. */
.new-version :deep(> button),
.new-version :deep(> button:hover) {
  background: #c62828;
  color: #fff;
  font-weight: 600;
  gap: 0.4rem;
  margin-right: 0.4rem;
  padding-inline: 0.7rem;
}

.new-version :deep(> button:hover) {
  background: #a91f1f;
}

@media (max-width: 700px) {
  .text {
    display: none;
  }
}

.content {
  max-width: 26rem;
}

h2 {
  font-size: 1rem;
  margin: 0;
}

ul {
  margin: 0.6rem 0;
  max-height: 30dvh;
  overflow: auto;
  padding-left: 1.1rem;
}

li + li {
  margin-top: 0.4rem;
}

p {
  color: var(--f1-quiet);
  margin: 0.6rem 0;
  overflow-wrap: anywhere;
}

.problem {
  color: var(--f1-bad);
  white-space: pre-line;
}

.obstacle {
  color: var(--f1-warning);
}
</style>

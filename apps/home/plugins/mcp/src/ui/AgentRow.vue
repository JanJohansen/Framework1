<script setup lang="ts">
/** One agent in the list in Admin: when it was used, what it may do, what it has made or changed, and what it has done in the home. */
import { computed, ref } from "vue";
import { mcpLevels, momentText, type LiveObject, type Subscription } from "@f1/sdk";
import { ChoiceControl, useF1 } from "@f1/sdk/vue";
import { agentType, type AgentAction, type AgentChange } from "../types/index.ts";

/** `id` is that of the agent, such as `mcp/agent-claude`. */
const { id, canChange } = defineProps<{ id: string; canChange: boolean }>();

const f1 = useF1();
const clientName = id.slice(id.indexOf("/") + 1);
const agent = f1.subscribe(id) as Subscription<LiveObject | undefined>;
const client = f1.subscribe(`client/${clientName}`) as Subscription<LiveObject | undefined>;

const name = computed(() => agent.data?.name ?? clientName);
const level = computed(() => (agent.data?.config?.level as string | undefined) ?? agentType.config.level.default);
const address = computed(() => agent.data?.outputs.networkAddress?.value as string | undefined);
const changes = computed(() => (agent.data?.outputs.changes?.value ?? []) as readonly AgentChange[]);
const actions = computed(() => (agent.data?.outputs.actions?.value ?? []) as readonly AgentAction[]);
const state = computed(() => {
  const { waiting, refused, disabled } = client.data?.outputs ?? {};
  if (refused?.value === true) return "Refused";
  if (waiting?.value === true) return "Waits for approval";
  if (disabled?.value === true) return "Disabled";
  const lastUsed = agent.data?.outputs.lastUsed?.value as number | undefined;
  return lastUsed === undefined ? "Not used yet" : `Last used ${momentText(lastUsed, "minutes")}`;
});

const problem = ref("");
async function changeLevel(wanted: string) {
  problem.value = "";
  try {
    await f1.patch(id, { config: { level: wanted } });
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  }
}
</script>

<template>
  <li>
    <span class="name">{{ name }}<small>{{ [clientName, address].filter(Boolean).join(", ") }}</small></span>
    <span class="moment">{{ state }}</span>
    <ChoiceControl :label="`What ${name} can do`" :choices="mcpLevels" :model-value="level" :disabled="!canChange" @update:model-value="changeLevel" />
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
    <details v-if="changes.length > 0">
      <summary>Has changed {{ changes.length === 1 ? "one thing" : `${changes.length} things` }}</summary>
      <ul :aria-label="`What ${name} has changed`">
        <li v-for="{ at, name: changed, link } in changes" :key="link"><a :href="link">{{ changed }}</a><span class="moment">{{ momentText(at, "minutes") }}</span></li>
      </ul>
    </details>
    <details v-if="actions.length > 0">
      <summary>Last did something in the home {{ momentText(actions[0]!.at, "minutes") }}</summary>
      <ul :aria-label="`What ${name} has done`">
        <li v-for="({ at, name: about, link, what }, place) in actions" :key="`${at} ${place}`"><span class="done"><a :href="link">{{ about }}</a><small>{{ what }}</small></span><span class="moment">{{ momentText(at) }}</span></li>
      </ul>
    </details>
  </li>
</template>

<style scoped>
li {
  align-items: center;
  border-top: 1px solid var(--f1-line);
  display: flex;
  flex-wrap: wrap;
  gap: var(--f1-step) calc(var(--f1-step) * 4);
  justify-content: space-between;
  padding-block: calc(var(--f1-step) * 2);
}

.name {
  flex: 1;
  min-width: 10rem;
}

.name,
.done,
a {
  overflow-wrap: anywhere;
}

small {
  display: block;
}

small,
.moment {
  color: var(--f1-quiet);
}

.moment {
  font-variant-numeric: tabular-nums;
}

.problem {
  color: var(--f1-bad);
  margin: 0;
}

.problem,
details {
  flex-basis: 100%;
}

summary {
  cursor: pointer;
}

ul {
  list-style: none;
  margin: calc(var(--f1-step) * 2) 0 0;
  padding: 0 0 0 calc(var(--f1-step) * 4);
}
</style>

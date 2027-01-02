<script setup lang="ts">
/** What an agent has done and changed with tools of F1, the latest first. */
import { momentText } from "@f1/sdk";
import type { AgentAction } from "../types/own-types.ts";

const { name, actions } = defineProps<{ name: string; actions: readonly AgentAction[] }>();
</script>

<template>
  <details class="actions">
    <summary>Last did something in F1 {{ momentText(actions[0]!.at, "minutes") }}</summary>
    <ul :aria-label="`What ${name} has done in F1`">
      <li v-for="({ at, name: about, link, what }, place) in actions" :key="`${at} ${place}`"><span class="done"><a :href="link">{{ about }}</a> <small>{{ what }}</small></span><time>{{ momentText(at) }}</time></li>
    </ul>
  </details>
</template>

<style scoped>
.actions { font-size: var(--f1-text-normal); padding: var(--f1-step) calc(var(--f1-step) * 3.5) 0; }
summary { color: var(--f1-quiet); cursor: pointer; min-height: 1.6rem; }
ul { list-style: none; margin: 0; max-height: 30vh; overflow: auto; padding: 0; }
li { align-items: baseline; border-top: 1px solid var(--f1-line); display: flex; flex-wrap: wrap; gap: 0 calc(var(--f1-step) * 4); justify-content: space-between; padding-block: calc(var(--f1-step) * 1.5); }
.done { overflow-wrap: anywhere; }
small, time { color: var(--f1-quiet); font-size: var(--f1-text-small); }
time { font-variant-numeric: tabular-nums; }
</style>

<script setup lang="ts">
/** One entry in a conversation: a message, a tool that was used, or a question that has been answered. */
import { computed } from "vue";
import { clockText, momentText } from "@f1/sdk";
import { permissionChoices, type LoggedEntry } from "../types/own-types.ts";
import DetailText from "./DetailText.vue";

const { entry } = defineProps<{ entry: LoggedEntry }>();
const emit = defineEmits<{ showInDebugger: [] }>();
const answer = computed(() => entry.question?.answer);
const toolState = computed(() => (entry.end === undefined ? "still running" : entry.tool?.failed ? "failed" : ""));
</script>

<template>
  <div v-if="entry.question" class="answered">
    <p>{{ entry.question.text }}</p>
    <details><summary>What it was about</summary><DetailText :text="entry.question.detail" /></details>
    <p class="quiet-text">{{ answer ? `Answer: ${permissionChoices[answer].name}` : "It was not answered" }}<template v-if="entry.question.comment">, “{{ entry.question.comment }}”</template></p>
  </div>
  <details v-else-if="entry.tool" class="tool" :class="{ failed: entry.tool.failed }">
    <summary><b>{{ entry.tool.name }}</b> {{ Object.values(entry.tool.arguments)[0] }} <span class="quiet-text">{{ toolState }}</span></summary>
    <template v-for="(value, name) in entry.tool.arguments" :key="name"><small>{{ name }}</small><DetailText :text="typeof value === 'string' ? value : JSON.stringify(value, null, 2)" /></template>
    <template v-if="entry.tool.result !== undefined"><small>Result</small><DetailText :text="entry.tool.result" /></template>
    <small><template v-if="entry.tool.allowedBy">{{ entry.tool.allowedBy }}. </template><button type="button" class="quiet time" title="Shows it in the debugger" @click="emit('showInDebugger')">{{ clockText(entry.start) }}</button></small>
  </details>
  <div v-else class="message" :class="entry.from" :title="momentText(entry.start)">
    <small>{{ entry.from === "person" ? "To the agent" : entry.from === "harness" ? "The harness" : "The agent" }}, <button type="button" class="quiet time" title="Shows it in the debugger" @click="emit('showInDebugger')">{{ clockText(entry.start) }}</button></small>
    <div class="text">{{ entry.text ?? entry.title }}</div>
  </div>
</template>

<style scoped>
p { margin: 0 0 0.3rem; }
small, .quiet-text { color: var(--f1-quiet); font-size: 0.78rem; }
.text { white-space: pre-wrap; }
.message { max-width: 92%; }
.person { align-self: end; background: var(--f1-selected); border-radius: var(--f1-radius); padding: 0.45rem 0.7rem; }
.harness { border-left: 3px solid var(--f1-warning); padding-left: 0.6rem; }
.tool { border: 1px solid var(--f1-line); border-radius: var(--f1-radius); font-size: 0.82rem; padding: 0.15rem 0.6rem; }
.tool[open] { display: grid; gap: 0.3rem; padding-bottom: 0.5rem; }
.tool summary { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tool b { color: var(--f1-series-3); font-weight: 550; }
.failed summary .quiet-text { color: var(--f1-bad); }
.answered { background: var(--f1-raised); border-left: 4px solid var(--f1-series-5); border-radius: var(--f1-radius); padding: 0.5rem 0.8rem; }
.time { color: inherit; font-size: inherit; min-height: 0; padding: 0; text-decoration: underline dotted; }
summary { cursor: pointer; min-height: 1.6rem; }
</style>

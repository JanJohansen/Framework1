<script setup lang="ts">
/** The agent: its model and mode, its conversation, and what can be done to it. */
import { computed, nextTick, ref, watch } from "vue";
import QuestionCard from "./QuestionCard.vue";
import { chosen, entries, facts, selected, task, tell } from "./connection.ts";

const text = ref("");
const list = ref<HTMLElement>();
const shown = computed(() => entries.value.filter(({ type }) => type !== "request"));
const latest = computed(() => entries.value.at(-1));
const used = computed(() => entries.value.findLast(({ request }) => request?.tokensIn)?.request?.tokensIn);
function send() {
  if (!text.value.trim()) return;
  void tell("send", { text: text.value });
  text.value = "";
}
watch(() => [shown.value.length, latest.value?.request?.says], async () => {
  await nextTick();
  list.value?.scrollTo({ top: list.value.scrollHeight });
}, { immediate: true });
</script>

<template>
  <section v-if="facts" class="card" aria-label="Agent">
    <div class="card-heading"><span class="name">Developer 1</span><span class="status" :class="facts.status.split(' ')[0]!.toLowerCase()">{{ facts.status }}</span></div>
    <div class="facts">
      <label>Model <select :value="facts.model" @change="tell('model', { model: ($event.target as HTMLSelectElement).value })"><option v-for="model in facts.models" :key="model">{{ model }}</option></select></label>
      <label>Mode <select :value="facts.mode" @change="tell('mode', { mode: ($event.target as HTMLSelectElement).value })"><option>Plan</option><option>Manual</option><option>Accept edits</option></select></label>
      <span>Context: {{ used === undefined ? "not known yet" : `${used} tokens` }}</span>
      <details><summary>Runs without asking: {{ facts.allowed.length }}</summary>
        <div v-for="command in facts.allowed" :key="command" class="allowed"><pre>{{ command }}</pre><button type="button" class="quiet" @click="tell('removeAllowed', { command })">Remove</button></div>
      </details>
    </div>
    <div ref="list" class="list">
      <template v-if="!shown.length"><p class="quiet-text">It has not been given anything yet.</p><button type="button" @click="text = task">Use the practice task</button></template>
      <template v-for="entry in shown" :key="entry.id">
        <QuestionCard v-if="entry.question" :entry="entry" />
        <button v-else-if="entry.tool" type="button" class="tool" :class="{ selected: selected?.id === entry.id, failed: entry.tool.failed }" @click="chosen = entry.id"><b>{{ entry.tool.name }}</b> {{ entry.tool.arguments.path ?? entry.tool.arguments.command ?? entry.tool.arguments.text }}</button>
        <div v-else class="message" :class="entry.from">{{ entry.text }}</div>
      </template>
      <p v-if="latest?.type === 'request' && !latest.end" class="quiet-text">{{ latest.request!.says || (latest.request!.thoughts ? "It is thinking …" : "Waiting for the model …") }}</p>
    </div>
    <form @submit.prevent="send">
      <textarea v-model="text" rows="3" placeholder="Write to Developer 1" aria-label="Write to Developer 1" @keydown.enter.exact.prevent="send" />
      <div class="buttons">
        <button type="button" :disabled="facts.status === 'Free'" @click="tell('interrupt')">Interrupt</button>
        <button type="button" @click="tell('newSession')">New session</button>
        <button class="primary" :disabled="!text.trim()">Send</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
section { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: hidden; }
.name { flex: 1; }
.status { font-size: 0.8rem; font-weight: 550; }
.working { color: var(--f1-good); }
.waiting { color: var(--f1-warning); }
.free { color: var(--f1-quiet); }
.facts { border-bottom: 1px solid var(--f1-line); color: var(--f1-quiet); display: grid; font-size: 0.8rem; gap: 0.3rem; padding: 0.5rem 0.9rem; }
.facts label { align-items: center; display: grid; grid-template-columns: 3.7rem minmax(0, 1fr); }
summary { cursor: pointer; }
.allowed { align-items: center; display: grid; grid-template-columns: minmax(0, 1fr) auto; }
.list { display: flex; flex: 1; flex-direction: column; gap: 0.5rem; min-height: 0; overflow: auto; overflow-wrap: anywhere; padding: 0.7rem 0.9rem; }
.list > * { flex: none; margin: 0; }
.message { max-width: 94%; white-space: pre-wrap; }
.person { align-self: end; background: var(--f1-selected); border-radius: var(--f1-radius); padding: 0.45rem 0.7rem; }
.harness { color: var(--f1-quiet); font-size: 0.8rem; }
.tool { background: none; border: 1px solid var(--f1-line); color: var(--f1-quiet); font-size: 0.8rem; font-weight: 400; min-height: 1.7rem; overflow: hidden; padding: 0.1rem 0.6rem; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
.tool b { color: var(--f1-series-3); font-weight: 550; }
.tool.failed b { color: var(--f1-bad); }
.tool.selected { border-color: var(--f1-accent); }
form { border-top: 1px solid var(--f1-line); padding: 0.6rem 0.9rem; }
form textarea { resize: vertical; width: 100%; }
.buttons { display: flex; gap: 0.4rem; margin-top: 0.4rem; }
.buttons .primary { margin-left: auto; }
</style>

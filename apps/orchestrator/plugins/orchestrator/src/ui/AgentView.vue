<script setup lang="ts">
/** One agent: its conversation, what it asks, a field to write in, and its settings. Give it a `key`, since it is made for one agent. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { tellEditing, useF1 } from "@f1/sdk/vue";
import AgentSettings from "./AgentSettings.vue";
import ConversationEntry from "./ConversationEntry.vue";
import QuestionCard from "./QuestionCard.vue";
import { useAction } from "./use-action.ts";
import { statusNames, type ShownAgent, type ShownQuestion } from "./use-agents.ts";
import { useEntries } from "./use-entries.ts";

const { agent, questions, selected } = defineProps<{
  agent: ShownAgent;
  questions: readonly ShownQuestion[];
  /** The position of the entry that is selected. */
  selected?: number;
}>();
const emit = defineEmits<{ showInDebugger: [position: number] }>();
const f1 = useF1();
const { isBusy, problem, run } = useAction();
const { entries, hasEarlier, isLoaded, problem: readingProblem, readEarlier } = useEntries(() => ({ agent: agent.id, limit: 100 }));

/** Requests to the model are only in the debugger. An open question is shown with its buttons at the end. */
const shown = computed(() => entries.value.filter(({ type, end, question }) => type !== "request" && !(question && end === undefined)));
const isWorking = computed(() => agent.status === "working" || agent.status === "waiting");
const thousands = (tokens: number) => (tokens < 1000 ? String(tokens) : `${Math.round(tokens / 1000)}k`);

/** What the model has written so far of its present answer. */
const writing = ref<{ id: string; says: string; thoughts?: string }>();
let listening: { cancel(): void } | undefined;
watch(() => agent.agent, (id) => {
  listening?.cancel();
  writing.value = undefined;
  if (!id) return void (listening = undefined);
  const told = f1.subscribe(`${id}:outputs.writing`);
  told.onEvent(({ data }) => (writing.value = data as typeof writing.value));
  listening = told;
}, { immediate: true });
/** The request that the text belongs to has ended, and what was said is then an entry. */
const present = computed(() => {
  const request = entries.value.find(({ id }) => id === writing.value?.id);
  return agent.status === "working" && writing.value && request?.end === undefined ? writing.value : undefined;
});

const canSend = computed(() => f1.connection === "connected" && agent.status !== "stopped");
const text = ref("");
tellEditing(() => text.value.trim() !== "");
async function send() {
  const wanted = text.value;
  if (!wanted.trim() || isBusy.value || !canSend.value) return;
  if (await run(() => f1.call(`${agent.id}:calls.send`, { text: wanted }))) text.value = "";
}
const call = (name: string) => run(() => f1.call(`${agent.id}:calls.${name}`));

/** It stays at the end, unless somebody has gone up to read. */
const list = ref<HTMLElement>();
let isAtEnd = true;
const scrolled = () => (isAtEnd = list.value!.scrollHeight - list.value!.scrollTop - list.value!.clientHeight < 60);
function stayAtEnd() {
  if (isAtEnd) list.value?.scrollTo({ top: list.value.scrollHeight });
}
watch([shown, present, () => questions.length], () => nextTick(stayAtEnd));
// Such as when the settings are opened, or the keyboard of a phone.
const resizing = new ResizeObserver(stayAtEnd);
onMounted(() => resizing.observe(list.value!));
onBeforeUnmount(() => resizing.disconnect());
/** The one that is selected can be far back. */
watch([() => selected, isLoaded], async () => {
  if (selected === undefined || !isLoaded.value) return;
  isAtEnd = false;
  while (hasEarlier.value && selected < (entries.value[0]?.position ?? 0) && !readingProblem.value) await readEarlier();
  await nextTick();
  list.value?.querySelector(".selected")?.scrollIntoView({ block: "center" });
}, { immediate: true });
async function showEarlier() {
  const height = list.value!.scrollHeight;
  await readEarlier();
  await nextTick();
  list.value!.scrollTop += list.value!.scrollHeight - height;
}
</script>

<template>
  <section class="card agent" :aria-label="agent.name">
    <h2 class="card-heading">
      <slot name="before" />
      <span class="name">{{ agent.name }}</span>
      <span class="status" :class="agent.status">{{ statusNames[agent.status] }}</span>
      <slot name="after" />
    </h2>
    <p v-if="agent.problem" class="problem" role="alert">{{ agent.problem }}</p>
    <div class="facts">
      <span>{{ agent.model ?? "No model used yet" }}</span>
      <span v-if="agent.contextUsed">Context <meter v-if="agent.contextSize" :value="agent.contextUsed" :max="agent.contextSize" /> {{ thousands(agent.contextUsed) }}{{ agent.contextSize ? ` of ${thousands(agent.contextSize)}` : "" }}</span>
      <span v-if="agent.tokensUsed">{{ thousands(agent.tokensUsed) }} tokens used</span>
    </div>
    <AgentSettings :agent="agent" />
    <div ref="list" class="list" @scroll="scrolled">
      <p v-if="readingProblem" class="problem" role="alert">{{ readingProblem }}</p>
      <button v-if="hasEarlier" type="button" class="quiet" @click="showEarlier">Show earlier</button>
      <p v-if="isLoaded && !shown.length && !questions.length" class="quiet-text">It has not been given anything yet. Write below what it is to do.</p>
      <template v-for="(entry, index) in shown" :key="entry.position">
        <div v-if="index > 0 && entry.session !== shown[index - 1]!.session" class="new-session">New session</div>
        <ConversationEntry :entry="entry" :class="{ selected: entry.position === selected }" @show-in-debugger="emit('showInDebugger', entry.position)" />
      </template>
      <div v-if="present?.says" class="writing">{{ present.says }}</div>
      <p v-else-if="agent.status === 'working'" class="quiet-text">{{ present?.thoughts ? "The model is thinking …" : "Working …" }}</p>
      <QuestionCard v-for="question in questions" :key="question.id" :question="question" />
    </div>
    <form @submit.prevent="send">
      <textarea v-model="text" rows="2" :placeholder="`Write to ${agent.name}`" :aria-label="`Write to ${agent.name}`" @keydown.enter.exact.prevent="send" />
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <div class="buttons">
        <button type="button" :disabled="!isWorking" title="It stops what it does, and keeps the conversation" @click="call('interrupt')">Interrupt</button>
        <button type="button" class="danger" :disabled="!agent.session" title="It stops, and its session is over" @click="call('stop')">Stop</button>
        <button class="primary" :disabled="!text.trim() || isBusy || !canSend">Send</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.agent { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.name { flex: 1; }
.status { font-size: var(--f1-text-small); font-weight: 550; }
.working { color: var(--f1-good); }
.waiting { color: var(--f1-warning); }
.free { color: var(--f1-quiet); }
.stopped, .problem { color: var(--f1-bad); }
.problem { margin: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 3.5); }
.facts { color: var(--f1-quiet); display: flex; flex-wrap: wrap; font-size: var(--f1-text-small); gap: var(--f1-step) calc(var(--f1-step) * 5); padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3.5) 0; }
meter { vertical-align: middle; width: 5rem; }
.list { border-top: 1px solid var(--f1-line); display: flex; flex: 1; flex-direction: column; gap: calc(var(--f1-step) * 2); margin-top: calc(var(--f1-step) * 2); min-height: 8rem; overflow: auto; overflow-wrap: anywhere; padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 3.5); }
.list > * { flex: none; margin: 0; }
.list > .selected { outline: 2px solid var(--f1-accent); outline-offset: 3px; }
.quiet-text { color: var(--f1-quiet); }
.new-session { align-items: center; color: var(--f1-quiet); display: flex; font-size: var(--f1-text-small); gap: calc(var(--f1-step) * 2.5); }
.new-session::before, .new-session::after { background: var(--f1-line); content: ""; flex: 1; height: 1px; }
.writing { max-width: 92%; white-space: pre-wrap; }
form { border-top: 1px solid var(--f1-line); padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3.5); }
textarea { resize: vertical; width: 100%; }
.buttons { display: flex; gap: calc(var(--f1-step) * 1.5); margin-top: calc(var(--f1-step) * 1.5); }
.primary { margin-left: auto; }
</style>

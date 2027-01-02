<script setup lang="ts">
/** One agent: its conversation, what it asks, a field to write in, and its settings. Give it a `key`, since it is made for one agent. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ProgressText, tellEditing, useF1, useIsOffered } from "@f1/sdk/vue";
import { ReadAloud, TalkButton } from "@f1/speech-sdk";
import AgentActions from "./AgentActions.vue";
import AgentSettings from "./AgentSettings.vue";
import ConversationEntry from "./ConversationEntry.vue";
import QuestionCard from "./QuestionCard.vue";
import ToolsAccess from "./ToolsAccess.vue";
import { useAction } from "./use-action.ts";
import { statusNames, useAgents, type ShownAgent, type ShownQuestion } from "./use-agents.ts";
import { useEntries } from "./use-entries.ts";
import { useModelText } from "./use-model-text.ts";

const { agent, questions, selected } = defineProps<{
  agent: ShownAgent;
  questions: readonly ShownQuestion[];
  /** The position of the entry that is selected. */
  selected?: number;
}>();
const textOf = useModelText();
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

/** What takes time right now. A model that is not in the memory is loaded first, which can take a minute, and nobody tells F1 about that. */
const doing = computed(() => {
  if (present.value?.thoughts) return "Thinking";
  const latest = entries.value.at(-1);
  return latest?.type === "request" && latest.end === undefined ? "Waiting for the model, which may have to be loaded first" : "Working";
});

const canSend = computed(() => f1.connection === "connected" && agent.status !== "stopped");
const text = ref("");
tellEditing(() => text.value.trim() !== "");
async function send() {
  const wanted = text.value;
  if (!wanted.trim() || isBusy.value || !canSend.value) return;
  if (await run(() => f1.call(`${agent.id}:calls.send`, { text: wanted }))) text.value = "";
}
/** What was said into the microphone goes to the field, where it can be read and corrected before it is sent. */
const canTalk = useIsOffered(TalkButton);
const canReadAloud = useIsOffered(ReadAloud);
const { definitions } = useAgents();
const definition = computed(() => definitions.value.find(({ id }) => id === agent.definition));
/** What its answers are read aloud with, which is the same in every browser. */
const textToSpeech = computed(() => definition.value?.textToSpeech || undefined);
const addHeard = (heard: string) => (text.value = [text.value.trim(), heard].filter(Boolean).join(" "));
/** The latest that the agent has said, also while it is still written. It has the ID of the request to the model that it is the answer to, so that it is the same when it is complete. */
const said = computed(() => {
  if (present.value?.says) return { id: present.value.id, text: present.value.says.trimStart(), isComplete: false };
  const place = entries.value.findLastIndex(({ type, from, end, text: words }) => type === "message" && from === "agent" && end !== undefined && words);
  if (place < 0) return undefined;
  const latest = entries.value[place]!;
  const request = entries.value.slice(0, place).findLast(({ type }) => type === "request");
  return { id: request?.id ?? String(latest.position), text: latest.text! };
});
const call = (name: string) => run(() => f1.call(`${agent.id}:calls.${name}`));
/** Another each time that somebody interrupts, since what is read aloud then stops too. */
const interruptions = ref(0);
function interrupt(name: "interrupt" | "stop") {
  interruptions.value++;
  void call(name);
}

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
      <span>{{ agent.model ? textOf(agent.model) : "No model used yet" }}</span>
      <span v-if="agent.contextUsed">Context <meter v-if="agent.contextSize" :value="agent.contextUsed" :max="agent.contextSize" /> {{ thousands(agent.contextUsed) }}{{ agent.contextSize ? ` of ${thousands(agent.contextSize)}` : "" }}</span>
      <span v-if="agent.tokensUsed">{{ thousands(agent.tokensUsed) }} tokens used</span>
    </div>
    <ToolsAccess v-if="definition?.tools?.length" class="access" :definition="definition.id" only-problems />
    <AgentSettings :agent="agent" />
    <AgentActions v-if="agent.actions?.length" :name="agent.name" :actions="agent.actions" />
    <div ref="list" class="list" @scroll="scrolled">
      <p v-if="readingProblem" class="problem" role="alert">{{ readingProblem }}</p>
      <button v-if="hasEarlier" type="button" class="quiet" @click="showEarlier">Show earlier</button>
      <p v-if="isLoaded && !shown.length && !questions.length" class="quiet-text">No messages yet. Write a task below.</p>
      <template v-for="(entry, index) in shown" :key="entry.position">
        <div v-if="index > 0 && entry.session !== shown[index - 1]!.session" class="new-session">New session</div>
        <ConversationEntry :entry="entry" :class="{ selected: entry.position === selected }" @show-in-debugger="emit('showInDebugger', entry.position)" />
      </template>
      <div v-if="present?.says" class="writing">{{ present.says }}</div>
      <p v-else-if="agent.status === 'working'"><ProgressText :key="doing" :text="doing" /></p>
      <QuestionCard v-for="question in questions" :key="question.id" :question="question" />
    </div>
    <form @submit.prevent="send">
      <textarea v-model="text" rows="2" :placeholder="`Write to ${agent.name}`" :aria-label="`Write to ${agent.name}`" @keydown.enter.exact.prevent="send" />
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <div class="buttons">
        <TalkButton v-if="canTalk" :text-to-speech="textToSpeech" :is-disabled="!canSend" @heard="addHeard" />
        <!-- What was said before it was opened is not read. -->
        <ReadAloud v-if="canReadAloud && isLoaded" :key="interruptions" :said="said" :text-to-speech="textToSpeech" />
        <button type="button" :disabled="!isWorking" title="It stops what it does, and keeps the conversation" @click="interrupt('interrupt')">Interrupt</button>
        <button type="button" class="danger" :disabled="!agent.session" title="It stops, and its session is over" @click="interrupt('stop')">Stop</button>
        <ProgressText v-if="isBusy" text="Sending" />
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
.access { padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3.5) 0; }
.list { border-top: 1px solid var(--f1-line); display: flex; flex: 1; flex-direction: column; gap: calc(var(--f1-step) * 2); margin-top: calc(var(--f1-step) * 2); min-height: 8rem; overflow: auto; overflow-wrap: anywhere; padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 3.5); }
.list > * { flex: none; margin: 0; }
.list > .selected { outline: 2px solid var(--f1-accent); outline-offset: 3px; }
.quiet-text { color: var(--f1-quiet); }
.new-session { align-items: center; color: var(--f1-quiet); display: flex; font-size: var(--f1-text-small); gap: calc(var(--f1-step) * 2.5); }
.new-session::before, .new-session::after { background: var(--f1-line); content: ""; flex: 1; height: 1px; }
.writing { max-width: 92%; white-space: pre-wrap; }
form { border-top: 1px solid var(--f1-line); padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3.5); }
textarea { resize: vertical; width: 100%; }
.buttons { align-items: center; display: flex; flex-wrap: wrap; gap: calc(var(--f1-step) * 1.5); margin-top: calc(var(--f1-step) * 1.5); }
.primary { margin-left: auto; }
</style>

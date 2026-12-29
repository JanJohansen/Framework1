<script setup lang="ts">
/** One member: what it is, its conversation about a task, and what can be done to it. For the person, everything that waits. */
import { computed, nextTick, ref, watch } from "vue";
import QuestionCard from "./QuestionCard.vue";
import { allowed, entries, entriesOf, inThousands, member, modeOf, open, selected, selectEntry, setMode, state, statusOf, task, write } from "./player.ts";
import { memberOf, nameOf, type Mode } from "./story.ts";

const contextSize = 32_000;
const one = computed(() => memberOf(member.value));
const isPerson = computed(() => member.value === "you");
const sessions = computed(() => [...new Set(entriesOf(member.value).map((entry) => entry.task))]);
/** The session about the selected task, or else the latest. */
const session = computed(() => (task.value !== undefined && sessions.value.includes(task.value) ? task.value : sessions.value.at(-1)));
/** Requests to the model are only in the debugger. */
const conversation = computed(() => entriesOf(member.value).filter((entry) => entry.task === session.value && entry.type !== "request"));
const received = computed(() => entries.value.filter(({ travel, task: about }) => travel?.to === member.value && about === session.value));
const shown = computed(() => [...conversation.value, ...received.value].sort((first, second) => first.start - second.start));
const used = computed(() => entriesOf(member.value).filter((entry) => entry.request && entry.task === session.value).at(-1)?.request?.tokensIn ?? 0);
const isThinking = computed(() => statusOf(member.value) === "Working" && state.value.current[member.value] === session.value && entriesOf(member.value).at(-1)?.type === "request");
const text = ref("");
const list = ref<HTMLElement>();

function send() {
  if (!text.value.trim()) return;
  write({ title: text.value, text: text.value, task: session.value });
  text.value = "";
}
watch([() => shown.value.length, member, session], async () => {
  await nextTick();
  list.value?.scrollTo({ top: list.value.scrollHeight });
}, { immediate: true });
</script>

<template>
  <section class="card" aria-label="Agent">
    <div class="card-heading">
      <span class="name">{{ isPerson ? "What waits for you" : one.name }}</span>
      <span v-if="!isPerson" class="status" :class="statusOf(member).split(' ')[0]!.toLowerCase()">{{ statusOf(member) }}</span>
    </div>
    <div v-if="isPerson" class="list">
      <p v-if="!open.length" class="quiet-text">Nothing waits for you.</p>
      <div v-for="entry in open" :key="entry.id" class="waiting-item">
        <span class="quiet-text">{{ entry.member === "you" ? "For approval" : memberOf(entry.member).name }}, {{ nameOf(entry.task) }}, {{ state.tasks[entry.task]?.title }}</span>
        <QuestionCard :question="entry.question!" />
      </div>
      <h2>Runs without asking</h2>
      <p v-if="!allowed.length" class="quiet-text">No commands yet. One is added when a question is answered with “Always allow this”.</p>
      <pre v-for="command in allowed" :key="command">{{ command }}</pre>
    </div>
    <template v-else>
      <div class="facts">
        <span>{{ one.harness }}, {{ one.model }}</span>
        <label>Mode <select :value="modeOf(member)" @change="setMode(($event.target as HTMLSelectElement).value as Mode)"><option>Plan</option><option>Manual</option><option>Accept edits</option></select></label>
        <label v-if="sessions.length">Session <select :value="session" @change="task = Number(($event.target as HTMLSelectElement).value)"><option v-for="id in sessions" :key="id" :value="id">{{ id }} {{ state.tasks[id]?.title }}</option></select></label>
        <span class="context" :title="`${used} of ${contextSize} tokens`">Context <meter :value="used" :max="contextSize" /> {{ inThousands(used) }} of 32k</span>
      </div>
      <div ref="list" class="list">
        <p v-if="!shown.length" class="quiet-text">It has not been given anything yet.</p>
        <template v-for="entry in shown" :key="entry.id">
          <QuestionCard v-if="entry.question" :question="entry.question" />
          <button v-else-if="entry.tool" type="button" class="tool" :class="{ selected: selected?.id === entry.id }" @click="selectEntry(entry)"><b>{{ entry.tool.name }}</b> {{ Object.values(entry.tool.arguments)[0] }}</button>
          <div v-else class="message" :class="{ received: entry.travel?.to === member, person: entry.from === 'you' || (entry.travel?.to === member && entry.travel?.from === 'you') }">
            <small v-if="entry.travel">{{ entry.travel.to === member ? `From ${memberOf(entry.travel.from).name}` : `To ${memberOf(entry.travel.to).name}` }}: {{ entry.title }}</small>
            <small v-else-if="entry.from === 'you'">You</small>
            {{ entry.text }}
          </div>
        </template>
        <p v-if="isThinking" class="quiet-text">The model is answering …</p>
      </div>
      <form @submit.prevent="send">
        <textarea v-model="text" rows="2" :placeholder="`Write to ${one.name}`" :aria-label="`Write to ${one.name}`" @keydown.enter.exact.prevent="send" />
        <div class="buttons">
          <button type="button" :disabled="statusOf(member) !== 'Working'" @click="write({ title: 'You interrupted', text: 'You interrupted what it was doing. (Nothing more happens in the prototype.)', task: session })">Interrupt</button>
          <button type="button" class="danger" :disabled="statusOf(member) === 'Free'" @click="write({ title: 'You stopped the task', text: 'You stopped the task. (Nothing more happens in the prototype.)', task: session })">Stop</button>
          <button class="primary" :disabled="!text.trim()">Send</button>
        </div>
      </form>
    </template>
  </section>
</template>

<style scoped>
section { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: hidden; }
.name { flex: 1; }
.status { font-size: 0.8rem; font-weight: 550; }
.working { color: var(--f1-good); }
.waiting { color: var(--f1-warning); }
.asks { color: var(--f1-series-7); }
.stopped { color: var(--f1-bad); }
.free { color: var(--f1-quiet); }
.facts { border-bottom: 1px solid var(--f1-line); color: var(--f1-quiet); display: grid; font-size: 0.8rem; gap: 0.3rem; padding: 0.5rem 0.9rem; }
.facts label { align-items: center; display: grid; grid-template-columns: 3.7rem minmax(0, 1fr); }
.context { align-items: center; display: flex; gap: 0.5rem; }
meter { flex: 1; }
.list { display: flex; flex: 1; flex-direction: column; gap: 0.5rem; min-height: 0; overflow: auto; overflow-wrap: anywhere; padding: 0.7rem 0.9rem; }
.list > * { flex: none; margin: 0; }
.list > h2 { margin-top: 1rem; }
.message { max-width: 92%; }
.message small { color: var(--f1-quiet); display: block; }
.received, .person { background: var(--f1-raised); border-radius: var(--f1-radius); padding: 0.45rem 0.7rem; }
.person { align-self: end; background: var(--f1-selected); }
.tool { background: none; border: 1px solid var(--f1-line); color: var(--f1-quiet); font-size: 0.8rem; font-weight: 400; min-height: 1.7rem; overflow: hidden; padding: 0.1rem 0.6rem; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
.tool b { color: var(--f1-series-3); font-weight: 550; }
.tool.selected { border-color: var(--f1-accent); }
.waiting-item { display: grid; gap: 0.3rem; }
form { border-top: 1px solid var(--f1-line); padding: 0.6rem 0.9rem; }
form textarea { resize: vertical; width: 100%; }
.buttons { display: flex; gap: 0.4rem; margin-top: 0.4rem; }
.buttons .primary { margin-left: auto; }
</style>

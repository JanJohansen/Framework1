<script setup lang="ts">
/** Everything about one entry. What the harness does not tell is shown as not known. */
import { computed, ref, watch } from "vue";
import { momentText } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { permissionChoices, type EntryFound, type LoggedEntry } from "../types/own-types.ts";
import DetailText from "./DetailText.vue";
import { useModelText } from "./use-model-text.ts";

const { position, agentName } = defineProps<{ position: number; agentName(id: string): string | undefined }>();
const textOf = useModelText();
const emit = defineEmits<{ select: [position: number]; showAgent: [entry: LoggedEntry] }>();
const f1 = useF1();
const found = ref<EntryFound>();
const problem = ref<string>();

async function read() {
  const wanted = position;
  try {
    const answer = (await f1.call("orchestrator/log:calls.get", { position: wanted })) as EntryFound;
    if (wanted === position) [found.value, problem.value] = [answer, undefined];
  } catch (error) {
    if (wanted === position) [found.value, problem.value] = [undefined, (error as Error).message];
  }
}
const isThere = f1.subscribe("orchestrator/log:online");
watch([() => position, () => isThere.data === true && f1.connection === "connected"], ([, canRead]) => {
  if (canRead) void read();
}, { immediate: true });
f1.subscribe("orchestrator/log:outputs.entry").onEvent(({ data }) => {
  const entry = data as LoggedEntry;
  // Also when the next one of the agent has come, so that the button for it can be used.
  if (entry.position === position || (entry.agent === found.value?.entry.agent && found.value.after === undefined)) void read();
});

const entry = computed(() => found.value?.entry);
const names = { message: "Message", request: "Request to a model", tool: "Tool", question: "Question" };
const from = { person: "To the agent", agent: "From the agent", harness: "From the harness" };
const known = (value: unknown) => value ?? (entry.value?.end === undefined ? "Not known yet" : "Not known");
const lasted = computed(() => (entry.value?.end === undefined ? undefined : (entry.value.end - entry.value.start) / 1000));
</script>

<template>
  <section class="inspector" aria-label="Inspector">
    <h2 class="card-heading">
      <span class="name">{{ entry ? names[entry.type] : "Entry" }}</span>
      <button type="button" class="quiet" :disabled="found?.before === undefined" aria-label="The one before" title="The one before of the same agent" @click="emit('select', found!.before!)">‹</button>
      <button type="button" class="quiet" :disabled="found?.after === undefined" aria-label="The next" title="The next of the same agent" @click="emit('select', found!.after!)">›</button>
    </h2>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
    <div v-else-if="entry" class="facts">
      <p class="quiet-text">
        <button type="button" class="quiet link" title="Shows it in the conversation" @click="emit('showAgent', entry)">{{ agentName(entry.agent) ?? "An agent that is removed" }}</button><br />
        {{ momentText(entry.start, "milliseconds") }}, {{ lasted === undefined ? "still going on" : `took ${lasted.toFixed(1)} s` }}
      </p>
      <template v-if="entry.request">
        <p v-if="entry.request.error" class="problem" role="alert">{{ entry.request.error }}</p>
        <table>
          <tbody>
            <tr><th>Model</th><td>{{ textOf(entry.request.model) }}</td></tr>
            <tr><th>Tokens in</th><td>{{ known(entry.request.tokensIn) }}</td></tr>
            <tr><th>Tokens out</th><td>{{ known(entry.request.tokensOut) }}</td></tr>
            <tr><th>Messages sent</th><td>{{ known(entry.request.messages) }}</td></tr>
          </tbody>
        </table>
        <h2>Answer</h2>
        <DetailText v-if="entry.request.says" :text="entry.request.says" />
        <p v-else class="quiet-text">{{ entry.end === undefined ? "Not known yet" : "Only the use of tools" }}</p>
        <h2>Thoughts</h2>
        <DetailText v-if="entry.request.thoughts" :text="entry.request.thoughts" /><p v-else class="quiet-text">{{ known(undefined) }}</p>
        <h2>Instructions</h2>
        <DetailText v-if="entry.request.instructions" :text="entry.request.instructions" /><p v-else class="quiet-text">{{ known(undefined) }}</p>
      </template>
      <template v-else-if="entry.tool">
        <h2>{{ entry.tool.name }}</h2>
        <template v-for="(value, name) in entry.tool.arguments" :key="name"><small>{{ name }}</small><DetailText :text="typeof value === 'string' ? value : JSON.stringify(value, null, 2)" /></template>
        <h2>{{ entry.tool.failed ? "It failed" : "Result" }}</h2>
        <DetailText v-if="entry.tool.result !== undefined" :text="entry.tool.result" /><p v-else class="quiet-text">{{ entry.end === undefined ? "Still running" : "Not known" }}</p>
        <p v-if="entry.tool.allowedBy" class="quiet-text">Why it was allowed: {{ entry.tool.allowedBy }}</p>
      </template>
      <template v-else-if="entry.question">
        <p>{{ entry.question.text }}</p>
        <DetailText :text="entry.question.detail" />
        <p>{{ entry.question.answer ? `Answer: ${permissionChoices[entry.question.answer].name}` : entry.end === undefined ? "Nobody has answered yet" : "It was not answered" }}<template v-if="entry.question.comment">, “{{ entry.question.comment }}”</template></p>
      </template>
      <template v-else>
        <p v-if="entry.from" class="quiet-text">{{ from[entry.from] }}</p>
        <p class="message">{{ entry.text ?? entry.title }}</p>
      </template>
      <details>
        <summary>Raw entry</summary>
        <DetailText :text="JSON.stringify(entry, null, 2)" />
      </details>
    </div>
  </section>
</template>

<style scoped>
.inspector { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.card-heading { border-radius: 0; gap: 0; }
.name { flex: 1; }
.facts { overflow: auto; overflow-wrap: anywhere; padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3.5); }
p { margin: 0 0 calc(var(--f1-step) * 2); }
.message { white-space: pre-wrap; }
small, .quiet-text { color: var(--f1-quiet); }
small { font-size: var(--f1-text-small); }
.problem { color: var(--f1-bad); }
.inspector > .problem { margin: calc(var(--f1-step) * 3); }
.link { color: var(--f1-text); font-weight: 550; margin-left: calc(var(--f1-step) * -2.5); min-height: 0; }
summary { cursor: pointer; padding: calc(var(--f1-step) * 2.5) 0; }
th { white-space: nowrap; width: 1%; }
</style>

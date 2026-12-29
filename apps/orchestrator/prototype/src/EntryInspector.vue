<script setup lang="ts">
/** Everything about the entry that is selected in the time line, or else the latest of the selected member. */
import { computed } from "vue";
import { answerTo, chosenEntry, clock, endOf, entriesOf, isGoingOn, selected, selectEntry, showLatest, state, typeNames } from "./player.ts";
import { memberOf, nameOf, type Entry } from "./story.ts";

const neighbours = computed(() => {
  const list = selected.value ? entriesOf(selected.value.member) : [];
  const place = list.findIndex(({ id }) => id === selected.value?.id);
  return { before: list[place - 1], after: list[place + 1] };
});
/** Made up, in the way of the events of a harness. */
const raw = ({ id, type, member, task, title, tool, request, question }: Entry) => JSON.stringify({ event: type === "tool" ? "tool_execution_end" : type === "request" ? "turn_end" : "message_end", id, agent: memberOf(member).name, task, ...(tool ?? request ?? (question && { command: question.command, text: question.text }) ?? { text: title }) }, null, 2);
</script>

<template>
  <div class="inspector">
    <div class="card-heading">
      <span class="name">{{ selected ? typeNames[selected.type] : "Nothing yet" }}</span>
      <button v-if="chosenEntry" type="button" class="quiet" @click="showLatest">Latest</button>
      <button type="button" class="quiet" :disabled="!neighbours.before" aria-label="The one before" title="The one before" @click="selectEntry(neighbours.before!)">‹</button>
      <button type="button" class="quiet" :disabled="!neighbours.after" aria-label="The next" title="The next" @click="selectEntry(neighbours.after!)">›</button>
    </div>
    <div v-if="selected" class="facts">
      <p class="quiet-text">
        {{ memberOf(selected.member).name }}, {{ nameOf(selected.task) }}, {{ state.tasks[selected.task]?.title }}<br />
        {{ clock(selected.start) }}, {{ isGoingOn(selected) ? "still going on, for" : "took" }} {{ (endOf(selected) - selected.start).toFixed(1) }} s
      </p>
      <template v-if="selected.request">
        <table>
          <tbody>
            <tr><th>Model</th><td>{{ selected.request.model }}</td></tr>
            <tr><th>Tokens in</th><td>{{ selected.request.tokensIn }}</td></tr>
            <tr><th>Tokens out</th><td>{{ isGoingOn(selected) ? "Not known yet" : selected.request.tokensOut }}</td></tr>
            <tr><th>Messages sent</th><td>{{ selected.request.messages }}</td></tr>
          </tbody>
        </table>
        <h2>Answer</h2>
        <p>{{ isGoingOn(selected) ? "…" : selected.request.says }}</p>
        <h2>Instructions</h2>
        <pre>{{ selected.request.instructions }}</pre>
      </template>
      <template v-else-if="selected.tool">
        <h2>{{ selected.tool.name }}</h2>
        <template v-for="(value, name) in selected.tool.arguments" :key="name"><span class="quiet-text">{{ name }}</span><pre>{{ value }}</pre></template>
        <h2>Result</h2>
        <pre>{{ isGoingOn(selected) ? "Still running" : selected.tool.result }}</pre>
        <p v-if="selected.tool.allowedBy" class="quiet-text">{{ selected.tool.allowedBy }}.</p>
      </template>
      <template v-else-if="selected.question">
        <p>{{ selected.question.text }}</p>
        <pre v-if="selected.question.command">{{ selected.question.command }}</pre>
        <p>{{ answerTo(selected.question) ? `Answer: ${selected.question.choices.find(({ value }) => value === answerTo(selected!.question!)!.choice)?.label}` : "Nobody has answered yet" }}</p>
        <p v-if="answerTo(selected.question)?.comment">“{{ answerTo(selected.question)!.comment }}”</p>
      </template>
      <template v-else>
        <p v-if="selected.travel">From {{ memberOf(selected.travel.from).name }} to {{ memberOf(selected.travel.to).name }}: {{ selected.title }}</p>
        <p>{{ selected.text }}</p>
      </template>
      <details>
        <summary>What the harness itself said</summary>
        <pre>{{ raw(selected) }}</pre>
      </details>
    </div>
  </div>
</template>

<style scoped>
.inspector { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.card-heading { border-radius: 0; gap: 0; padding-right: 0.3rem; }
.name { flex: 1; }
.facts { overflow: auto; overflow-wrap: anywhere; padding: 0.6rem 0.9rem; }
p { margin: 0 0 0.5rem; }
summary { cursor: pointer; padding: 0.4rem 0; }
th { white-space: nowrap; width: 1%; }
</style>

<script setup lang="ts">
/** The user requests of a team, and its tasks in their columns. What waits for a person has a mark, in whatever column it is. */
import { mostReturns, type Column } from "../types/own-types.ts";
import type { ShownAgent, ShownQuestion } from "./use-agents.ts";
import { inShort, numberOf, stateNames, type ShownRequest, type ShownTask } from "./use-teams.ts";

const { columns, tasks, agents, questions } = defineProps<{ columns: readonly Column[]; tasks: readonly ShownTask[]; requests: readonly ShownRequest[]; agents: readonly ShownAgent[]; questions: readonly ShownQuestion[]; selected?: string }>();
const emit = defineEmits<{ select: [key: string] }>();
const lastColumn = () => columns.at(-1)!.key;
const inColumn = (key: string) => tasks.filter(({ column }) => column === key);
const partsOf = (request: ShownRequest) => tasks.filter((task) => task.request === request.id);
const doneOf = (request: ShownRequest) => partsOf(request).filter(({ column }) => column === lastColumn()).length;
const nameOf = (member: string) => agents.find(({ id }) => id === member)?.name ?? "An agent";
const isWaiting = (job: ShownTask | ShownRequest) => job.hold !== undefined || questions.some(({ task, member }) => task === job.id || (job.member !== undefined && member === job.member));
const waitsForTurn = (job: ShownTask | ShownRequest) => job.resume !== undefined && job.hold === undefined;
/** Why nobody has it, or who has. */
function about(task: ShownTask, { type }: Column): string | undefined {
  if (task.member) return `${nameOf(task.member)}${waitsForTurn(task) ? " waits for its turn" : ""}`;
  const open = task.waitsFor.filter((id) => tasks.some((other) => other.id === id && other.column !== lastColumn()));
  if (open.length) return `Waits for task ${open.map(numberOf).join(", ")}`;
  return type === "describe" ? "Is not described yet" : type === "queue" || type === "work" ? "Nobody has it yet" : undefined;
}
</script>

<template>
  <div class="requests">
    <button v-for="request in requests" :key="request.id" type="button" class="request" :class="{ selected: request.key === selected }" :aria-pressed="request.key === selected" @click="emit('select', request.key)">
      <small>User request {{ numberOf(request.key) }}</small>
      <b>{{ request.name }}</b>
      <span v-if="isWaiting(request)" class="waits">Waits for you</span>
      <span v-if="request.state === 'finished'" class="finished">Finished</span>
      <template v-else-if="partsOf(request).length"><progress :value="doneOf(request)" :max="partsOf(request).length" /><small>{{ doneOf(request) }} of {{ partsOf(request).length }} {{ partsOf(request).length === 1 ? "task" : "tasks" }} done</small></template>
      <small v-else>{{ request.member ? `${nameOf(request.member)} ${waitsForTurn(request) ? "waits for its turn" : "refines it into tasks"}` : stateNames[request.state] }}</small>
    </button>
  </div>
  <div class="board" :style="{ gridTemplateColumns: `repeat(${columns.length}, minmax(9rem, 1fr))` }">
    <section v-for="column in columns" :key="column.key" :aria-label="column.name">
      <h3>{{ column.name }} <span>{{ inColumn(column.key).length || "" }}</span></h3>
      <TransitionGroup name="card">
        <button v-for="task in inColumn(column.key)" :key="task.id" type="button" class="task" :class="{ selected: task.key === selected }" :aria-pressed="task.key === selected" @click="emit('select', task.key)">
          <b>{{ numberOf(task.key) }} {{ task.name }}</b>
          <span v-if="isWaiting(task)" class="waits">Waits for you</span>
          <small v-if="about(task, column)">{{ about(task, column) }}</small>
          <small v-if="task.returns" class="back">Sent back {{ task.returns }} of {{ mostReturns }}</small>
          <small v-if="task.tokensUsed">{{ inShort(task.tokensUsed) }} tokens</small>
        </button>
      </TransitionGroup>
    </section>
  </div>
</template>

<style scoped>
.requests { display: flex; flex-direction: column; gap: var(--f1-step); max-height: 9rem; overflow: auto; padding: 0 calc(var(--f1-step) * 3); }
.request { align-items: center; background: var(--f1-card); border: 1px solid var(--f1-line); display: flex; flex: none; flex-wrap: wrap; font-weight: 400; gap: calc(var(--f1-step) * 0.5) calc(var(--f1-step) * 3); text-align: left; }
.request b { flex: 1; min-width: 8rem; overflow-wrap: anywhere; }
progress { accent-color: var(--f1-good); width: 7rem; }
.finished { color: var(--f1-good); font-weight: 650; }
.board { display: grid; flex: 1; gap: calc(var(--f1-step) * 1.5); min-height: 14rem; overflow: auto; padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3) calc(var(--f1-step) * 3); }
section { background: var(--f1-surface); border-radius: var(--f1-radius); padding: calc(var(--f1-step) * 1.5); }
h3 { font-size: var(--f1-text-small); margin: 0 0 calc(var(--f1-step) * 1.5) var(--f1-step); }
h3 span { color: var(--f1-quiet); font-weight: 400; }
.task { align-items: start; background: var(--f1-card); border: 1px solid var(--f1-line); display: flex; flex-direction: column; font-weight: 400; gap: calc(var(--f1-step) * 0.5); line-height: 1.3; margin-bottom: calc(var(--f1-step) * 1.5); overflow-wrap: anywhere; padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 2); text-align: left; width: 100%; }
.task:hover:enabled, .request:hover:enabled { background: var(--f1-raised); }
.task.selected, .request.selected { background: var(--f1-selected); border-color: var(--f1-accent); }
small { color: var(--f1-quiet); }
.waits { color: var(--f1-warning); font-size: var(--f1-text-small); font-weight: 650; }
.back { color: var(--f1-warning); }
.card-enter-active { transition: 0.35s; }
.card-enter-from { opacity: 0; translate: -1rem; }
@media (prefers-reduced-motion: reduce) { .card-enter-active { transition: none; } }
</style>

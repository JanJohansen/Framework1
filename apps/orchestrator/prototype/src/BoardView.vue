<script setup lang="ts">
/** The tasks in their columns. A task that waits for a person has a mark, in whatever column it is. */
import { entries, inThousands, open, selectTask, state, task, tokensOf } from "./player.ts";
import { columns, memberOf, type Column } from "./story.ts";

const inColumn = (column: Column) => Object.values(state.value.tasks).filter((one) => one.column === column);
const isWaiting = (id: number) => open.value.some((entry) => entry.task === id);
const tokens = (id: number) => tokensOf(entries.value.filter((entry) => entry.task === id));
</script>

<template>
  <div class="board">
    <section v-for="column in columns" :key="column" :aria-label="column">
      <h3>{{ column }} <span>{{ inColumn(column).length || "" }}</span></h3>
      <TransitionGroup name="card">
        <button v-for="one in inColumn(column)" :key="one.id" type="button" class="task" :class="{ selected: task === one.id }" :aria-pressed="task === one.id" @click="selectTask(one.id)">
          <b>{{ one.id }} {{ one.title }}</b>
          <span v-if="isWaiting(one.id)" class="waits-mark">Waits for you</span>
          <small v-if="one.holder">{{ memberOf(one.holder).name }}</small>
          <small v-else-if="one.waitsFor.length">Waits for {{ one.waitsFor.join(", ") }}</small>
          <small v-else-if="column !== 'Done'">Nobody has it</small>
          <small v-if="one.sentBack" class="back">Sent back {{ one.sentBack }} of 3</small>
          <small v-if="tokens(one.id)">{{ inThousands(tokens(one.id)) }} tokens</small>
        </button>
      </TransitionGroup>
    </section>
  </div>
</template>

<style scoped>
.board { display: grid; flex: 1; gap: 0.3rem; grid-template-columns: repeat(6, minmax(7.4rem, 1fr)); min-height: 0; overflow: auto; padding: 0.5rem; }
section { background: var(--f1-surface); border-radius: var(--f1-radius); padding: 0.4rem; }
h3 { font-size: 0.8rem; margin: 0 0 0.4rem 0.2rem; }
h3 span { color: var(--f1-quiet); font-weight: 400; }
.task { align-items: start; background: var(--f1-card); border: 1px solid var(--f1-line); display: flex; flex-direction: column; font-weight: 400; gap: 0.15rem; line-height: 1.3; margin-bottom: 0.4rem; padding: 0.45rem 0.55rem; text-align: left; width: 100%; }
.task:hover:enabled { background: var(--f1-raised); }
.task.selected { background: var(--f1-selected); border-color: var(--f1-accent); }
small { color: var(--f1-quiet); }
.back { color: var(--f1-warning); }
.card-enter-active { transition: 0.35s; }
.card-enter-from { opacity: 0; translate: -1rem; }
</style>

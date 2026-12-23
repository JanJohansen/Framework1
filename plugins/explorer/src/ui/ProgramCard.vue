<script setup lang="ts">
// PROTOTYPE. A running program, as versions A and B draw it.
import type { Program } from "./made-up.ts";
defineProps<{ program: Program; isSelected?: boolean }>();
</script>

<template>
  <button type="button" class="card" :class="{ problem: program.problem && !program.isAway, away: program.isAway }" :aria-pressed="isSelected">
    <strong>{{ program.title }}</strong>
    <small v-if="program.problem">{{ program.isAway ? "Not connected" : "Not running" }}</small>
    <small v-else><template v-if="program.owns">{{ program.owns }} {{ program.owns === 1 ? "object" : "objects" }}</template><template v-if="program.owns && program.subscriptions"> · </template><template v-if="program.subscriptions">{{ program.subscriptions }} subscr.</template></small>
  </button>
</template>

<style scoped>
.card { background: var(--f1-frame); border: 1px solid var(--f1-border); border-radius: 0.6rem; display: flex; flex-direction: column; justify-content: center; line-height: 1.3; overflow: hidden; padding: 0.3rem 0.6rem; text-align: left; }
strong { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; width: 100%; }
small { color: var(--f1-quiet); white-space: nowrap; }
.card[aria-pressed="true"] { background: var(--f1-selected); border-color: var(--f1-accent); }
.problem { border: 1px dashed var(--f1-bad); }
.problem small { color: var(--f1-bad); }
.away { border-style: dashed; }
.away strong { color: var(--f1-quiet); font-weight: 400; }
</style>

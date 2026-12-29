<script setup lang="ts">
/** A question of the agent, with everything that is needed to answer it. */
import { ref } from "vue";
import { tell } from "./connection.ts";
import type { Choice, Entry } from "./types.ts";

const { entry } = defineProps<{ entry: Entry }>();
const comment = ref("");
const names: Record<Choice, string> = { yes: "Yes", always: "Always allow this", no: "No" };
</script>

<template>
  <div class="question" :class="{ open: !entry.end }">
    <p>{{ entry.question!.text }}</p>
    <pre>{{ entry.question!.detail }}</pre>
    <p v-if="entry.end" class="quiet-text">{{ entry.question!.answer ? `You answered: ${names[entry.question!.answer]}` : "It was interrupted" }}<template v-if="entry.question!.comment">, “{{ entry.question!.comment }}”</template></p>
    <template v-else>
      <input v-model="comment" placeholder="Why not, or what instead (sent with No)" aria-label="Why not, or what instead" />
      <div class="choices"><button v-for="choice in entry.question!.choices" :key="choice" type="button" :class="{ primary: choice === 'yes' }" @click="tell('answer', { id: entry.id, choice, comment: (choice === 'no' && comment) || undefined })">{{ names[choice] }}</button></div>
    </template>
  </div>
</template>

<style scoped>
.question { background: var(--f1-raised); border-left: 4px solid var(--f1-series-5); border-radius: var(--f1-radius); padding: 0.6rem 0.8rem; }
.open { border-color: var(--f1-warning); box-shadow: 0 0 0 1px var(--f1-warning); }
p { margin: 0 0 0.4rem; }
pre { max-height: 22rem; overflow: auto; }
input { margin-bottom: 0.4rem; width: 100%; }
.choices { display: flex; flex-wrap: wrap; gap: 0.4rem; }
</style>

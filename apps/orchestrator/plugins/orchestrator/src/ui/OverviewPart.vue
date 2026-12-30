<script setup lang="ts">
/** How many agents there are, and what waits for a person. */
import { computed } from "vue";
import { useViewPath } from "@f1/sdk/vue";
import QuestionCard from "./QuestionCard.vue";
import { keyOf, useAgents } from "./use-agents.ts";

const changePath = useViewPath();
const { agents, questions } = useAgents();
const working = computed(() => agents.value.filter(({ status }) => status === "working").length);
const nameOf = (id: string) => agents.value.find((agent) => agent.id === id)?.name ?? "An agent";
</script>

<template>
  <div class="overview">
    <section class="card" aria-label="Agents">
      <h2 class="card-heading">Agents</h2>
      <button type="button" class="quiet number" @click="changePath('agents')"><b>{{ agents.length }}</b> {{ agents.length === 1 ? "agent" : "agents" }}, {{ working }} working</button>
    </section>
    <section class="card" aria-label="Waits for you">
      <h2 class="card-heading">Waits for you</h2>
      <div class="questions">
        <p v-if="!questions.length">Nothing waits for you.</p>
        <div v-for="question in questions" :key="question.id">
          <button type="button" class="quiet" @click="changePath(`agents/${keyOf(question.member)}`)">{{ nameOf(question.member) }}</button>
          <QuestionCard :question="question" />
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.overview { display: grid; gap: 0.8rem; max-width: 50rem; }
.number { padding: 0.8rem 1rem; }
.number b { font-size: 1.5rem; margin-right: 0.2rem; }
.questions { display: grid; gap: 0.8rem; padding: 0.8rem 1rem; }
p { color: var(--f1-quiet); margin: 0; }
</style>

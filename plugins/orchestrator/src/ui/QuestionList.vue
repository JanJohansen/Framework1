<script setup lang="ts">
/** Everything that waits for a person, with the buttons to answer. The heading of each leads to what it is about. */
import { useViewPath } from "@f1/sdk/vue";
import { agentPath, teamPath } from "./address.ts";
import QuestionCard from "./QuestionCard.vue";
import { keyOf, type ShownQuestion } from "./use-agents.ts";
import { isAbout, type ShownRequest, type ShownTask } from "./use-teams.ts";

const { jobs } = defineProps<{ questions: readonly ShownQuestion[]; jobs: readonly (ShownTask | ShownRequest)[] }>();
const changePath = useViewPath();
function show(question: ShownQuestion) {
  const job = jobs.find((each) => isAbout(question, each));
  changePath(job ? teamPath(keyOf(job.team), { selected: job.key }) : agentPath(keyOf(question.member)));
}
</script>

<template>
  <div class="questions">
    <p v-if="!questions.length">Nothing waits for you.</p>
    <div v-for="question in questions" :key="question.id">
      <button type="button" class="quiet" @click="show(question)">{{ question.name }}</button>
      <QuestionCard :question="question" />
    </div>
  </div>
</template>

<style scoped>
.questions { display: grid; gap: calc(var(--f1-step) * 3); padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4); }
p { color: var(--f1-quiet); margin: 0; }
</style>

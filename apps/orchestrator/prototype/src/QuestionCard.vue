<script setup lang="ts">
/** A question to a person, with its choices, and afterwards what was answered. */
import { computed, ref } from "vue";
import { answer, answerTo } from "./player.ts";
import type { Question } from "./story.ts";

const { question } = defineProps<{ question: Question }>();
const comment = ref("");
const isCommenting = ref(false);
const given = computed(() => answerTo(question));
function choose(value: string, hasComment?: boolean) {
  if (hasComment && !isCommenting.value) return void (isCommenting.value = true);
  answer(question, value, comment.value || undefined);
}
</script>

<template>
  <div class="question" :class="{ open: !given }">
    <p>{{ question.text }}</p>
    <pre v-if="question.command">{{ question.command }}</pre>
    <p v-if="given" class="quiet-text">You answered: {{ question.choices.find(({ value }) => value === given!.choice)?.label }}<template v-if="given.comment">, “{{ given.comment }}”</template></p>
    <template v-else>
      <textarea v-if="isCommenting" v-model="comment" rows="2" placeholder="What should be changed?" aria-label="What should be changed?" />
      <div class="choices">
        <button v-for="({ value, label, hasComment }, index) in question.choices" :key="value" type="button" :class="{ primary: index === 0 && !isCommenting }" @click="choose(value, hasComment)">{{ label }}</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.question { background: var(--f1-raised); border-left: 4px solid var(--f1-series-5); border-radius: var(--f1-radius); padding: 0.6rem 0.8rem; }
.open { border-color: var(--f1-warning); box-shadow: 0 0 0 1px var(--f1-warning); }
p { margin: 0 0 0.4rem; }
textarea { margin-bottom: 0.4rem; width: 100%; }
.choices { display: flex; flex-wrap: wrap; gap: 0.4rem; }
</style>

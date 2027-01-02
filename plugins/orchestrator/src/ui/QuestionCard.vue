<script setup lang="ts">
/** A question that waits for a person, with its choices. */
import { ref } from "vue";
import { ProgressText, tellEditing, useF1 } from "@f1/sdk/vue";
import type { AnswerChoice } from "../types/own-types.ts";
import DetailText from "./DetailText.vue";
import { useAction } from "./use-action.ts";
import type { ShownQuestion } from "./use-agents.ts";

const { question } = defineProps<{ question: ShownQuestion }>();
const f1 = useF1();
const { isBusy, problem, run } = useAction();
const comment = ref("");
/** The answer that is being given a comment. */
const commenting = ref<AnswerChoice>();
tellEditing(() => commenting.value !== undefined && comment.value.trim() !== "");

function choose(choice: AnswerChoice) {
  // The agent does better when it is told why, but nobody has to write something.
  if (choice.hasComment && commenting.value?.value !== choice.value) return void (commenting.value = choice);
  void run(() => f1.call(`${question.id}:calls.answer`, { choice: choice.value, ...(comment.value.trim() && choice.hasComment && { comment: comment.value }) }));
}
</script>

<template>
  <div class="question" role="group" :aria-label="question.name">
    <p>{{ question.text }}</p>
    <DetailText v-if="question.detail" :text="question.detail" />
    <label v-if="commenting">
      {{ commenting.commentLabel }}
      <textarea v-model="comment" rows="2" @keydown.enter.exact.prevent="choose(commenting)" />
    </label>
    <div class="choices">
      <button v-for="(choice, index) in question.choices" :key="choice.value" type="button" :disabled="isBusy" :class="{ primary: commenting ? commenting.value === choice.value : index === 0 }" @click="choose(choice)">{{ commenting?.value === choice.value ? `Send “${choice.name}”` : choice.name }}</button>
      <ProgressText v-if="isBusy" text="Sending" />
      <button v-if="commenting" type="button" class="quiet" @click="commenting = undefined">Back</button>
    </div>
    <p v-if="problem" role="alert">{{ problem }}</p>
  </div>
</template>

<style scoped>
.question { background: var(--f1-raised); border-left: 4px solid var(--f1-warning); border-radius: var(--f1-radius); box-shadow: 0 0 0 1px var(--f1-warning); display: grid; gap: calc(var(--f1-step) * 2); padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 3); }
p { margin: 0; }
label { color: var(--f1-quiet); display: grid; font-size: var(--f1-text-small); gap: var(--f1-step); }
textarea { width: 100%; }
/* It lies on the colour that a button has elsewhere. */
.choices button:not(.primary, .danger, .quiet) { background: var(--f1-surface); }
.choices button:not(.primary, .danger, .quiet):hover:enabled { background: color-mix(in srgb, var(--f1-surface), var(--f1-text) 10%); }
.choices { display: flex; flex-wrap: wrap; gap: calc(var(--f1-step) * 1.5); }
[role="alert"] { color: var(--f1-bad); }
</style>

<script setup lang="ts">
/**
 * The notes of a script type, about what it does and how it works. They are saved shortly after the user stops writing, and are the same wherever the type is
 * used. What comes from somewhere else, such as from an AI agent, is shown as long as the user has not begun to write.
 */
import { onBeforeUnmount, ref, watch } from "vue";
import { longestNotes, type ScriptType } from "../types/script-types.ts";
import type { ScriptTypes } from "./use-script-types.ts";

const { slug, type, types, mayEdit } = defineProps<{ slug: string; type: ScriptType; types: ScriptTypes; mayEdit: boolean }>();
/** In milliseconds. */
const pause = 800;
const text = ref(type.notes);
const problem = ref("");
/** Whether something has been written that is not saved. */
let isWritten = false;
let waiting: ReturnType<typeof setTimeout> | undefined;

watch(() => type.notes, (notes) => !isWritten && notes !== text.value.trim() && (text.value = notes));

function write(event: Event) {
  text.value = (event.target as HTMLTextAreaElement).value;
  isWritten = true;
  clearTimeout(waiting);
  waiting = setTimeout(save, pause);
}
async function save() {
  clearTimeout(waiting);
  if (!isWritten) return;
  const saved = text.value;
  try {
    await types.change(slug, { notes: saved });
    problem.value = "";
    // More can have been written meanwhile, which is saved next.
    if (text.value === saved) isWritten = false;
  } catch (error) {
    problem.value = `The notes are not saved. ${(error as Error).message}`;
  }
}
onBeforeUnmount(save);
</script>

<template>
  <textarea aria-label="Notes" rows="3" :maxlength="longestNotes" :readonly="!mayEdit" :value="text" placeholder="What it does, how it works, and what is good to know" @input="write" @blur="save"></textarea>
  <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
</template>

<style scoped>
/* As high as the text, up to a point. */
textarea {
  box-sizing: border-box;
  field-sizing: content;
  max-height: 16rem;
  min-height: 4.5rem;
  resize: vertical;
  width: 100%;
}

.problem {
  color: var(--f1-bad);
  margin: 0;
}
</style>

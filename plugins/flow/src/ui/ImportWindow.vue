<script setup lang="ts">
/** Shows what a chosen file has, in a window over the page. A file that cannot be read is refused here, with the reason. */
import type { Scope } from "@f1/sdk";
import { readExportFile, type ExportFile } from "../types/export-file.ts";
import FlowWindow from "./FlowWindow.vue";
import ImportChoices from "./ImportChoices.vue";
import type { ScriptTypes } from "./use-script-types.ts";

const { text, inside, f1, types } = defineProps<{ /** What is in the file. */ text: string; /** The folder that it comes in, unless the user chooses another one. */ inside: string | undefined; f1: Scope; types: ScriptTypes }>();
const emit = defineEmits<{ close: []; done: [flows: readonly string[]] }>();

function read(): { file?: ExportFile; problem?: string } {
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    // The same words as for JSON that is something else.
  }
  try {
    return { file: readExportFile(content) };
  } catch (error) {
    return { problem: (error as Error).message };
  }
}
const { file, problem } = read();
</script>

<template>
  <FlowWindow title="Import" @close="emit('close')">
    <ImportChoices v-if="file" :file="file" :start-inside="inside" :f1="f1" :types="types" @done="(flows) => emit('done', flows)" />
    <p v-else class="problem" role="alert">{{ problem }}</p>
  </FlowWindow>
</template>

<style scoped>
.problem {
  color: var(--f1-bad);
  margin: 0;
}
</style>

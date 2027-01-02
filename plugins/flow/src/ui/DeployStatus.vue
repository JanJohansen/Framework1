<script setup lang="ts">
/** Says whether what is drawn is what runs. It is in the bar above the flow graph, and in the window with the code of a script. */
import { ProgressText } from "@f1/sdk/vue";
import type { Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();
</script>

<template>
  <ProgressText v-if="editor.isDeploying.value" text="Deploying" />
  <span v-else class="status" :class="{ waiting: editor.hasDraft.value }" role="status">{{ editor.status.value }}</span>
</template>

<style scoped>
.status {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  white-space: nowrap;
}

.waiting {
  color: var(--f1-warning);
}
</style>

<script setup lang="ts">
/** Lets the whole flow run as it is drawn. It is only there while that is not what runs already. It is in the bar above the flow graph, and in the window with the code of a script. */
import type { Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();
</script>

<template>
  <button v-if="editor.hasDraft.value" type="button" class="primary" :title="editor.isDisabled.value ? 'Deploy the draft. It runs when the flow is enabled' : 'Deploy the draft'" :aria-busy="editor.isBusy.value" :disabled="!editor.canEdit.value || editor.isBusy.value" @click="editor.deploy()">Deploy</button>
</template>

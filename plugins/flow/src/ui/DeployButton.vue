<script setup lang="ts">
/** Lets the whole flow run as it is drawn. It is in the bar above the drawing, and in the window with the code of a script. */
import type { Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();
</script>

<template>
  <button type="button" class="primary" :title="editor.isDisabled.value ? 'Let what is drawn run as soon as the flow is enabled' : 'Let what is drawn run'" :aria-busy="editor.isBusy.value" :disabled="!editor.canEdit.value || !editor.hasDraft.value || editor.isBusy.value" @click="editor.deploy()">Deploy</button>
</template>

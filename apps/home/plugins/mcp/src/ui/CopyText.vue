<script setup lang="ts">
/** A text that is to be used in another program, with a button that copies it. */
import { onBeforeUnmount, ref, useTemplateRef, watch } from "vue";

const { label, text, rows = 1 } = defineProps<{ label: string; text: string; rows?: number }>();

const field = useTemplateRef("field");
const isCopied = ref(false);
/** In milliseconds. How long the button says that the text has been copied. */
const saysSo = 2500;
let timer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(timer));
watch(() => text, () => (isCopied.value = false));

/** In this way since a browser has no clipboard for a page without encryption, which F1 is on the home network. */
function copy() {
  field.value!.select();
  isCopied.value = document.execCommand("copy");
  clearTimeout(timer);
  timer = setTimeout(() => (isCopied.value = false), saysSo);
}
</script>

<template>
  <div class="copy-text">
    <span aria-hidden="true">{{ label }}</span>
    <textarea ref="field" readonly :rows="rows" :aria-label="label" :value="text" spellcheck="false" @focus="field!.select()" />
    <button type="button" :aria-label="`Copy: ${label}`" @click="copy">{{ isCopied ? "Copied" : "Copy" }}</button>
  </div>
</template>

<style scoped>
.copy-text {
  align-items: start;
  display: grid;
  gap: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 2);
  grid-template-columns: 1fr auto;
  margin: calc(var(--f1-step) * 3) 0;
}

span {
  grid-column: 1 / -1;
}

textarea {
  box-sizing: border-box;
  field-sizing: content;
  font-family: var(--f1-code-font);
  overflow-wrap: anywhere;
  resize: vertical;
  width: 100%;
}
</style>

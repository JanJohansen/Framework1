<script setup lang="ts">
/**
 * The code of a script. It is written in an editor that knows the ports and underlines mistakes, which is loaded when it is needed for the first time. Until
 * then, for somebody who may only look, and if it cannot be loaded, it is a plain field. Whoever shows it decides how large it is.
 */
import { nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import type { Settings } from "../types/block-types.ts";
import type { ScriptEditor } from "./script-editor.ts";
import { insertExample } from "./script-help.ts";
import type { Mistake } from "./script-mistakes.ts";

const { id, label, settings, disabled, mayEdit, whenChecked } = defineProps<{ id: string; label: string; /** All settings of the script. */ settings: Settings; /** Right now, such as while there is no contact with F1. */ disabled: boolean; mayEdit: boolean; /** Called each time the code has been checked. It is no event, since the last check can come when this is gone. */ whenChecked: (mistakes: readonly Mistake[]) => void }>();
const emit = defineEmits<{ change: [code: string] }>();

const place = useTemplateRef("place");
const plain = useTemplateRef("plain");
const editor = shallowRef<ScriptEditor>();
const code = () => settings.code as string;
let isGone = false;
/** Whether the user has been in the plain field, so that the place of its cursor means something. */
let hasBeenInPlain = false;
const enterPlain = () => void (hasBeenInPlain = true);

async function open() {
  let loaded: typeof import("./script-editor.ts");
  try {
    loaded = await import("./script-editor.ts");
  } catch {
    // The plain field works, and the next script tries again.
    return;
  }
  await loaded.lastCheck();
  if (isGone || !mayEdit || editor.value) return;
  const field = plain.value;
  const cursor = field && document.activeElement === field ? field.selectionStart : undefined;
  editor.value = loaded.createScriptEditor(place.value!, { code: code(), settings, isReadOnly: disabled, label, onChange: (changed) => emit("change", changed), onChecked: whenChecked });
  if (cursor !== undefined) editor.value.goTo(cursor);
}
function close() {
  editor.value?.dispose();
  editor.value = undefined;
}
onMounted(() => mayEdit && void open());
watch(() => mayEdit, (may) => (may ? void open() : close()));
watch(() => settings, (now) => {
  editor.value?.setPorts(now);
  editor.value?.setCode(now.code as string);
});
watch(() => disabled, (isDisabled) => editor.value?.setReadOnly(isDisabled));
onBeforeUnmount(() => {
  isGone = true;
  close();
});

/** Puts an example in the code, where the user was last. */
async function insert(example: string) {
  const inserted = insertExample(code(), example, editor.value ? editor.value.cursor() : hasBeenInPlain ? plain.value!.selectionStart : undefined);
  emit("change", inserted.code);
  await nextTick();
  if (editor.value) return editor.value.goTo(inserted.place);
  plain.value!.focus();
  plain.value!.setSelectionRange(inserted.place, inserted.place);
}
defineExpose({ insert, focus: () => editor.value?.focus(), hasFocus: () => editor.value?.hasFocus() === true });
</script>

<template>
  <div class="code">
    <!-- The keys of the flow graph would otherwise work in the code. -->
    <div v-show="editor" ref="place" class="editor" data-own-keys data-own-look></div>
    <textarea v-if="!editor" :id="id" ref="plain" spellcheck="false" wrap="off" :disabled="disabled || !mayEdit" :aria-label="label" :value="code()" @focus="enterPlain" @input="(event) => emit('change', (event.target as HTMLTextAreaElement).value)"></textarea>
  </div>
</template>

<style scoped>
.code {
  height: 100%;
}

.editor {
  border: 1px solid var(--f1-border);
  border-radius: var(--f1-radius);
  box-sizing: border-box;
  height: 100%;
  /* Its corners are otherwise in front of the round ones. */
  overflow: hidden;
}

textarea {
  display: block;
  font: var(--f1-text-small)/1.5 var(--f1-code-font);
  height: 100%;
  resize: none;
  tab-size: 2;
  width: 100%;
}
</style>

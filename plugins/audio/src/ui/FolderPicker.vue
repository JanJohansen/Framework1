<script setup lang="ts">
/** The folder picker: a window with the folders of the computer that F1 runs on. One goes into a folder by clicking it, and chooses the one that is open. A path can also be pasted, such as that of a network share. Only administrators can list folders. */
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { ProgressText, useF1 } from "@f1/sdk/vue";
import { managerId } from "../types/index.ts";
import { problemOf } from "./use-audio.ts";

const { start } = defineProps<{ /** What the folder is for, such as "Music folder". */ label: string; /** The path that is open from the start. Empty for the top. */ start: string }>();
const emit = defineEmits<{ choose: [path: string]; close: [] }>();

interface Listed {
  readonly path: string;
  readonly parent: string | null;
  readonly audioFiles: number;
  readonly folders: readonly { readonly name: string; readonly path: string }[];
}
const f1 = useF1();
const listed = ref<Listed>();
const isReading = ref(false);
const problem = ref<string>();
const window = useTemplateRef("window");
let latest = 0;

/** Shows what is in a folder. What is shown stays when it cannot be read. Returns whether it could. */
async function open(folder: string): Promise<boolean> {
  const mine = ++latest;
  isReading.value = true;
  problem.value = undefined;
  try {
    const found = (await f1.call(`${managerId}:calls.listFolders`, { folder })) as Listed;
    if (mine === latest) listed.value = found;
    return true;
  } catch (error) {
    if (mine === latest) problem.value = problemOf(error);
    return false;
  } finally {
    if (mine === latest) isReading.value = false;
  }
}
onMounted(async () => {
  window.value!.showModal();
  // The folder that was chosen can be gone. One then begins at the top, and still sees why.
  if ((await open(start)) || start === "") return;
  const why = problem.value;
  await open("");
  problem.value ??= why;
});
// Then the focus returns to the button that opened it.
onBeforeUnmount(() => window.value?.close());

function choose() {
  emit("choose", listed.value!.path);
  window.value!.close();
}
</script>

<template>
  <!-- It can be inside the form of a configuration, which must not take the keys and the text for its own. -->
  <dialog ref="window" class="card" :aria-label="`Choose ${label}`" @close="emit('close')" @click.self="window!.close()" @input.stop @change.stop>
    <h2>{{ label }}</h2>
    <p class="intro">The folders of the computer that Framework1 runs on.</p>
    <div class="place">
      <button type="button" :disabled="!listed || listed.parent === null" @click="open(listed!.parent!)">Up</button>
      <input type="text" aria-label="Path" placeholder="Choose a drive, or paste a path" :value="listed?.path ?? start" @keydown.enter.prevent="open(($event.target as HTMLInputElement).value)" />
    </div>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
    <ul v-if="listed" aria-label="Folders">
      <li v-for="folder in listed.folders" :key="folder.path"><button type="button" class="quiet" @click="open(folder.path)">{{ folder.name }}</button></li>
      <li v-if="listed.folders.length === 0" class="none">There are no folders in it.</li>
    </ul>
    <footer>
      <ProgressText v-if="isReading" text="Reading the folder" />
      <span v-else-if="listed?.path" class="count" role="status">{{ listed.audioFiles === 0 ? "No audio files" : listed.audioFiles === 1 ? "1 audio file" : `${listed.audioFiles} audio files` }} directly in this folder</span>
      <span class="space" />
      <button type="button" @click="window!.close()">Cancel</button>
      <button type="button" class="primary" :disabled="!listed?.path || isReading" @click="choose">Choose this folder</button>
    </footer>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: var(--f1-shadow-dialog);
  box-sizing: border-box;
  color: var(--f1-text);
  font-weight: 400;
  overflow-wrap: anywhere;
  padding: calc(var(--f1-step) * 4);
  text-align: start;
  width: min(38rem, 100vw - 2rem);
}

dialog[open] {
  display: grid;
  gap: calc(var(--f1-step) * 3);
  grid-template-columns: minmax(0, 1fr);
}

dialog::backdrop {
  background: var(--f1-shade);
}

h2,
p {
  margin: 0;
}

.intro,
.count,
.none {
  color: var(--f1-quiet);
}

.problem {
  color: var(--f1-bad);
}

.place {
  display: flex;
  gap: calc(var(--f1-step) * 2);
}

.place input {
  flex: 1;
  min-width: 0;
}

/* The same height in every folder, so that the buttons stay where they are. */
ul {
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-radius);
  height: min(20rem, 45vh);
  list-style: none;
  margin: 0;
  overflow-y: auto;
  padding: var(--f1-step);
}

li button {
  justify-content: flex-start;
  text-align: start;
  width: 100%;
}

li.none {
  padding: calc(var(--f1-step) * 2);
}

footer {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 3);
}

.space {
  flex: 1;
}
</style>

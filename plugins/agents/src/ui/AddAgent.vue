<script setup lang="ts">
/** The window that adds an agent. It asks for a name, and then shows the key together with what connects the agent, which cannot be shown again. */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { agentsId } from "../types/index.ts";
import { addressOfServer, isOnlyHere, lineForClaudeCode } from "./connecting.ts";

const { port } = defineProps<{ port: number }>();
const emit = defineEmits<{ close: [] }>();

const f1 = useF1();
const window = useTemplateRef("window");
const line = useTemplateRef("line");
onMounted(() => window.value!.showModal());
// Then the focus returns to the button that opened it.
onBeforeUnmount(() => window.value?.close());

const name = ref("");
const key = ref<string>();
const problem = ref("");
const isAsking = ref(false);
const isCopied = ref(false);
const { hostname } = location;
const address = computed(() => addressOfServer(hostname, port));

async function add() {
  isAsking.value = true;
  problem.value = "";
  try {
    const made = (await f1.call(`${agentsId}:calls.add`, { name: name.value })) as { key: string; client: string };
    // Whoever adds it is an administrator, so nobody has to approve it afterwards.
    await f1.call(`${made.client}:calls.approve`, { administrator: true });
    key.value = made.key;
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  } finally {
    isAsking.value = false;
  }
}

/** In this way since a browser has no clipboard for a page without encryption, which F1 is on the home network. */
function copy() {
  line.value!.select();
  isCopied.value = document.execCommand("copy");
}
</script>

<template>
  <dialog ref="window" class="card" aria-label="Add an agent" @close="emit('close')">
    <form v-if="!key" @submit.prevent="add">
      <h2>Add an agent</h2>
      <p>Give each computer or program its own, so that one can be shut out alone.</p>
      <label>Name <input v-model="name" autofocus required maxlength="60" placeholder="Claude on the laptop" /></label>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <footer>
        <button type="button" @click="window!.close()">Cancel</button>
        <button type="submit" class="primary" :disabled="isAsking || name.trim() === ''">Add</button>
      </footer>
    </form>
    <template v-else>
      <h2>{{ name.trim() }} has been added</h2>
      <p>Run this line in a terminal on the computer of the agent, to connect Claude Code. <strong>The key in it is shown only now.</strong></p>
      <textarea ref="line" readonly rows="4" aria-label="The line that connects Claude Code" :value="lineForClaudeCode(address, key)" @focus="line!.select()" />
      <p>Another program needs the address <code>{{ address }}</code> and the header <code>Authorization</code>, with the text from <code>Bearer</code> on.</p>
      <p v-if="isOnlyHere(hostname)" class="notice">The address works only on this computer. For an agent on another one, write the IP address of this computer instead of {{ hostname }}.</p>
      <footer>
        <button type="button" @click="copy">{{ isCopied ? "Copied" : "Copy the line" }}</button>
        <button type="button" class="primary" @click="window!.close()">Done</button>
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: 0 1rem 4rem #0009;
  box-sizing: border-box;
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  padding: 1rem;
  width: min(38rem, 100vw - 2rem);
}

dialog::backdrop {
  background: #0008;
}

h2 {
  color: var(--f1-text);
  font-size: 1.15rem;
  margin: 0;
  overflow-wrap: anywhere;
}

p {
  margin: 0.75rem 0;
  overflow-wrap: anywhere;
}

label {
  display: grid;
  gap: 0.35rem;
}

textarea {
  box-sizing: border-box;
  font-family: monospace;
  overflow-wrap: anywhere;
  resize: vertical;
  width: 100%;
}

.problem {
  color: var(--f1-bad);
}

.notice {
  color: var(--f1-warning);
}

footer {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: flex-end;
  margin-top: 1.25rem;
}
</style>

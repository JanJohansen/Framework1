<script setup lang="ts">
/** The window that adds an agent. It asks for a name, and then shows the key, which cannot be shown again, together with what connects each program. */
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { mcpId } from "../types/index.ts";
import ConnectProgram from "./ConnectProgram.vue";
import CopyText from "./CopyText.vue";

const { address } = defineProps<{ address: string }>();
const emit = defineEmits<{ close: [] }>();

const f1 = useF1();
const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
// Then the focus returns to the button that opened it.
onBeforeUnmount(() => window.value?.close());

const name = ref("");
const key = ref<string>();
const problem = ref("");
const isAsking = ref(false);

async function add() {
  isAsking.value = true;
  problem.value = "";
  try {
    const made = (await f1.call(`${mcpId}:calls.add`, { name: name.value })) as { key: string; client: string };
    // At once, since it is not shown again whatever happens next.
    key.value = made.key;
    // Whoever adds it is an administrator, so nobody has to approve it afterwards.
    await f1.call(`${made.client}:calls.approve`, { administrator: true });
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  } finally {
    isAsking.value = false;
  }
}
</script>

<template>
  <dialog ref="window" class="card" aria-label="Add an agent" @close="emit('close')">
    <form v-if="!key" @submit.prevent="add">
      <h2>Add an agent</h2>
      <p>Give each computer or program its own, so that each can be disabled separately.</p>
      <label>Name <input v-model="name" autofocus required maxlength="60" placeholder="Claude on the laptop" /></label>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <footer>
        <button type="button" @click="window!.close()">Cancel</button>
        <button type="submit" class="primary" :disabled="isAsking || name.trim() === ''">Add</button>
      </footer>
    </form>
    <template v-else>
      <h2>{{ name.trim() }} has been added</h2>
      <p>Give the address and the key to the program that is to use F1. <strong>The key is shown only now.</strong></p>
      <p v-if="problem" class="problem" role="alert">It could not be approved, so approve it as an administrator under “Waiting for approval”. {{ problem }}</p>
      <CopyText label="Address" :text="address" />
      <CopyText label="Key" :text="key" :rows="2" />
      <h3>How to connect a program</h3>
      <ConnectProgram :address="address" :agent-key="key" />
      <footer>
        <button type="button" class="primary" @click="window!.close()">Done</button>
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: var(--f1-shadow-dialog);
  box-sizing: border-box;
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  padding: calc(var(--f1-step) * 4);
  width: min(38rem, 100vw - 2rem);
}

dialog::backdrop {
  background: var(--f1-shade);
}

h2 {
  color: var(--f1-text);
  font-size: var(--f1-text-large);
  margin: 0;
  overflow-wrap: anywhere;
}

p {
  margin: calc(var(--f1-step) * 3) 0;
  overflow-wrap: anywhere;
}

label {
  display: grid;
  gap: calc(var(--f1-step) * 1.5);
}

h3 {
  color: var(--f1-text);
  font-size: var(--f1-text-large);
  margin: calc(var(--f1-step) * 5) 0 calc(var(--f1-step) * 2);
}

.problem {
  color: var(--f1-bad);
}

footer {
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 3);
  justify-content: flex-end;
  margin-top: calc(var(--f1-step) * 5);
}
</style>

<script setup lang="ts">
/** Asks what a client is to be called, such as "Kitchen tablet". Nothing else about it changes, so it does not have to be approved again. */
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { longestName, type ShownClient } from "./clients.ts";
import { useCalls } from "./use-calls.ts";

const { client } = defineProps<{ client: ShownClient }>();
const emit = defineEmits<{ close: [] }>();
const { call, problem } = useCalls(() => client.id);
const name = ref(client.givenName ?? "");
/** What it is called without a name. */
const usualTitle = (client.isBrowser && client.description) || client.name;

const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
// Then the focus returns to the button that opened it.
onBeforeUnmount(() => window.value?.close());

async function save() {
  await call("rename", { name: name.value });
  if (problem.value === undefined) window.value?.close();
}
</script>

<template>
  <dialog ref="window" class="card" aria-label="Rename a client" @close="emit('close')" @click.self="window!.close()">
    <form @submit.prevent="save">
      <h2>Rename {{ client.title }}</h2>
      <label>Name <input v-model="name" autofocus autocomplete="off" :maxlength="longestName" :placeholder="usualTitle" /></label>
      <p>Such as “Tablet on the wall”. Without a name, it is called “{{ usualTitle }}”.</p>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <footer>
        <button type="button" @click="window!.close()">Cancel</button>
        <button type="submit" class="primary">Save</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: var(--f1-shadow-dialog);
  box-sizing: border-box;
  color: var(--f1-text);
  overflow-wrap: anywhere;
  padding: 1rem;
  width: min(28rem, 100vw - 2rem);
}

dialog::backdrop {
  background: var(--f1-shade);
}

h2 {
  color: var(--f1-text);
  font-size: 1.15rem;
  margin: 0;
}

label {
  display: block;
  margin-top: 1rem;
}

input {
  box-sizing: border-box;
  display: block;
  margin-top: 0.3rem;
  width: 100%;
}

p {
  color: var(--f1-quiet);
  margin: 0.75rem 0 0;
}

.problem {
  color: var(--f1-bad);
}

footer {
  display: flex;
  gap: 0.75rem;
  justify-content: flex-end;
  margin-top: 1.25rem;
}
</style>

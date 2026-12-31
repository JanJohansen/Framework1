<script setup lang="ts">
/** Asks in a window over the page before something is removed. What that leads to is in the slot. */
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { problemOf } from "./use-audio.ts";

const { carryOut } = defineProps<{ name: string; /** Removes it. If it fails, the window stays and says why. */ carryOut: () => Promise<unknown> }>();
const emit = defineEmits<{ close: [] }>();
const isBusy = ref(false);
const problem = ref<string>();
const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
// Then the focus returns to the button that opened it.
onBeforeUnmount(() => window.value?.close());

async function remove() {
  isBusy.value = true;
  problem.value = undefined;
  try {
    await carryOut();
    window.value?.close();
  } catch (error) {
    problem.value = problemOf(error);
  }
  isBusy.value = false;
}
</script>

<template>
  <dialog ref="window" class="card" :aria-label="`Remove ${name}?`" @close="emit('close')" @click.self="window!.close()">
    <form @submit.prevent="remove">
      <h2>Remove {{ name }}?</h2>
      <p><slot /></p>
      <p v-if="problem" role="alert">{{ problem }}</p>
      <footer>
        <button type="button" autofocus @click="window!.close()">Cancel</button>
        <button type="submit" class="danger" :disabled="isBusy">Remove</button>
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
  padding: calc(var(--f1-step) * 4);
  width: min(30rem, 100vw - 2rem);
}

dialog::backdrop {
  background: var(--f1-shade);
}

h2 {
  margin: 0;
}

p {
  margin: calc(var(--f1-step) * 3) 0 0;
}

footer {
  display: flex;
  gap: calc(var(--f1-step) * 3);
  justify-content: flex-end;
  margin-top: calc(var(--f1-step) * 5);
}
</style>

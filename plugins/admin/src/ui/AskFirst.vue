<script setup lang="ts">
/** A question in a window over the page, before something is done that whoever asks for it should think about. The text is in the slot. */
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";

const { carryOut } = defineProps<{
  title: string;
  /** What the button that does it says. */
  action: string;
  /** Does it. If it fails, the window stays and says why. */
  carryOut: () => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();
const isBusy = ref(false);
const problem = ref<string>();

const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
// Then the focus returns to the button that opened it.
onBeforeUnmount(() => window.value?.close());

async function doIt() {
  isBusy.value = true;
  problem.value = undefined;
  try {
    await carryOut();
    window.value?.close();
  } catch (error) {
    problem.value = error instanceof Error ? error.message : String(error);
  }
  isBusy.value = false;
}
</script>

<template>
  <dialog ref="window" class="card" :aria-label="title" @close="emit('close')" @click.self="window!.close()">
    <form @submit.prevent="doIt">
      <h2>{{ title }}</h2>
      <slot />
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <footer>
        <button type="button" autofocus @click="window!.close()">Cancel</button>
        <button type="submit" class="primary" :disabled="isBusy">{{ action }}</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: var(--f1-shadow-dialog);
  box-sizing: border-box;
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  overflow-wrap: anywhere;
  padding: 1rem;
  width: min(30rem, 100vw - 2rem);
}

dialog::backdrop {
  background: var(--f1-shade);
}

h2 {
  color: var(--f1-text);
  font-size: 1.15rem;
  margin: 0;
}

.problem,
:slotted(p) {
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

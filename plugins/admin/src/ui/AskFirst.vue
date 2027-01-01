<script setup lang="ts">
/** A question in a window over the page, before something is done that whoever asks for it should think about. The text is in the slot. */
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { ProgressText } from "@f1/sdk/vue";

const { carryOut } = defineProps<{
  title: string;
  /** What the button that does it says. */
  action: string;
  /** What is shown while it is done, when it can take longer than a second, such as "Adding". */
  doing?: string;
  /** Whether it removes something. */
  isDanger?: boolean;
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
        <ProgressText v-if="isBusy && doing" :text="doing" />
        <button type="button" autofocus @click="window!.close()">Cancel</button>
        <button type="submit" :class="isDanger ? 'danger' : 'primary'" :disabled="isBusy">{{ action }}</button>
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
  padding: calc(var(--f1-step) * 4);
  width: min(30rem, 100vw - 2rem);
}

dialog::backdrop {
  background: var(--f1-shade);
}

h2 {
  color: var(--f1-text);
  font-size: var(--f1-text-large);
  margin: 0;
}

.problem,
:slotted(p) {
  margin: calc(var(--f1-step) * 3) 0 0;
}

footer {
  display: flex;
  gap: calc(var(--f1-step) * 3);
  justify-content: flex-end;
  margin-top: calc(var(--f1-step) * 5);
}
</style>

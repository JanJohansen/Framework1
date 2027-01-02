<script setup lang="ts">
/**
 * A window over the page, with a title and a button that closes it. Escape and a click beside it do the same. It is open for as long as it is on the page,
 * so whoever shows it takes it away on `close`. The slot `about` is beside the title, and `actions` at the other end of the same line. One that is `large`
 * fills most of the page, and what is in it gets the height that is left.
 */
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from "vue";

const { title, large = false } = defineProps<{ title: string; large?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const id = useId();
const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
onBeforeUnmount(() => window.value?.close());
</script>

<template>
  <!-- The keys of the flow graph would otherwise work through the window. -->
  <dialog ref="window" class="card" :class="{ large }" data-own-keys :aria-labelledby="id" @close="emit('close')" @click.self="window!.close()">
    <div class="inside">
      <header>
        <!-- A large window can be opened by an address, and Enter must not press its first button then, which can be Deploy. -->
        <h2 :id="id" :tabindex="large ? -1 : undefined" :autofocus="large">{{ title }} <small v-if="$slots.about"><slot name="about" /></small></h2>
        <span v-if="$slots.actions" class="actions"><slot name="actions" /></span>
        <button type="button" class="quiet close" aria-label="Close" title="Close" @click="window!.close()">✕</button>
      </header>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: var(--f1-shadow-dialog);
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  padding: 0;
  width: min(40rem, 100vw - 2rem);
}

.large {
  height: calc(100dvh - 2rem);
  max-width: none;
  overflow: hidden;
  width: calc(100vw - 2rem);
}

.large .inside {
  box-sizing: border-box;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100%;
}

h2:focus {
  outline: none;
}

.actions {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 3);
  margin-left: auto;
}

dialog::backdrop {
  background: var(--f1-shade);
}

.inside {
  display: grid;
  gap: calc(var(--f1-step) * 4);
  grid-template-columns: minmax(0, 1fr);
  padding: calc(var(--f1-step) * 4) calc(var(--f1-step) * 5) calc(var(--f1-step) * 5);
}

header {
  align-items: start;
  display: flex;
  gap: calc(var(--f1-step) * 4);
  justify-content: space-between;
}

h2 {
  color: var(--f1-text);
  font-size: var(--f1-text-title);
  margin: 0;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: 400;
}

.close {
  flex: none;
  min-width: var(--f1-control);
  padding: 0;
}
</style>

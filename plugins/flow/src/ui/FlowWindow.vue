<script setup lang="ts">
/**
 * A window over the page, with a title and a button that closes it. Escape and a click beside it do the same. It is open for as long as it is on the page,
 * so whoever shows it takes it away on `close`. The slot `about` is beside the title.
 */
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from "vue";

const { title } = defineProps<{ title: string }>();
const emit = defineEmits<{ close: [] }>();
const id = useId();
const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
onBeforeUnmount(() => window.value?.close());
</script>

<template>
  <!-- The keys of the drawing would otherwise work through the window. -->
  <dialog ref="window" class="card" data-own-keys :aria-labelledby="id" @close="emit('close')" @click.self="window!.close()">
    <div class="inside">
      <header>
        <h2 :id="id">{{ title }} <small v-if="$slots.about"><slot name="about" /></small></h2>
        <button type="button" class="quiet close" aria-label="Close" title="Close" @click="window!.close()">✕</button>
      </header>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  box-shadow: 0 1rem 4rem #0009;
  color: var(--f1-text);
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  padding: 0;
  width: min(40rem, 100vw - 2rem);
}

dialog::backdrop {
  background: #0008;
}

.inside {
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1fr);
  padding: 1rem 1.25rem 1.25rem;
}

header {
  align-items: start;
  display: flex;
  gap: 1rem;
  justify-content: space-between;
}

h2 {
  color: var(--f1-text);
  font-size: 1.25rem;
  margin: 0;
  overflow-wrap: anywhere;
}

small {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  font-weight: 400;
}

.close {
  flex: none;
  min-width: var(--f1-control);
  padding: 0;
}
</style>

<script setup lang="ts">
/** The configuration of a plugin, in a window over the page, with what is wrong with the plugin, such as a login that is not accepted. A plugin can have it on several objects, and each then has a heading. */
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { ConfigurationEditor } from "@f1/sdk/vue";
import type { ShownPlugin } from "./clients.ts";

defineProps<{ plugin: ShownPlugin }>();
const emit = defineEmits<{ close: [] }>();

const window = useTemplateRef("window");
onMounted(() => window.value!.showModal());
// Then the focus returns to the button that opened it.
onBeforeUnmount(() => window.value?.close());
</script>

<template>
  <dialog ref="window" class="card" :aria-label="`Configuration of ${plugin.title}`" @close="emit('close')" @click.self="window!.close()">
    <header>
      <h2>{{ plugin.title }} <small>Configuration</small></h2>
      <button type="button" class="quiet close" aria-label="Close" title="Close" @click="window!.close()">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
      </button>
    </header>
    <p v-for="text in plugin.problems" :key="text" class="problem" role="alert">{{ text }}</p>
    <section v-for="{ id, name } in plugin.configured" :key="id">
      <h3 v-if="plugin.configured.length > 1">{{ name }}</h3>
      <ConfigurationEditor :object="id" />
    </section>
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

dialog::backdrop {
  background: var(--f1-shade);
}

header {
  align-items: start;
  display: flex;
  gap: 1rem;
  justify-content: space-between;
  padding: 1rem;
}

h2 {
  color: var(--f1-text);
  font-size: 1.25rem;
  margin: 0;
  overflow-wrap: anywhere;
}

h2 small {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  font-weight: 400;
}

h3 {
  font-size: 0.95rem;
  margin: 0;
  padding: 0.65rem 1rem;
}

.problem {
  color: var(--f1-bad);
  margin: 0;
  overflow-wrap: anywhere;
  padding: 0 1rem 1rem;
}

.close {
  flex: none;
  min-width: var(--f1-control);
  padding: 0;
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 1.8;
}
</style>

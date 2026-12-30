<script setup lang="ts">
/** The configuration of a plugin, in a window over the page, with what is wrong with the plugin, such as a login that is not accepted. A plugin can have it on several objects, and each then has a heading. */
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { ConfigurationEditor, IconButton } from "@f1/sdk/vue";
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
      <IconButton icon="close" label="Close" @click="window!.close()" />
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
  gap: calc(var(--f1-step) * 4);
  justify-content: space-between;
  padding: calc(var(--f1-step) * 4);
}

h2 {
  color: var(--f1-text);
  font-size: var(--f1-text-title);
  margin: 0;
  overflow-wrap: anywhere;
}

h2 small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: 400;
}

h3 {
  font-size: var(--f1-text-normal);
  margin: 0;
  padding: calc(var(--f1-step) * 2.5) calc(var(--f1-step) * 4);
}

.problem {
  margin: 0 calc(var(--f1-step) * 4) calc(var(--f1-step) * 4);
}
</style>

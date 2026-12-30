<script setup lang="ts">
/**
 * The place on the page of something from a plugin, given as its content. It can be inside something of another plugin. The styles of the plugin count only here, and not in
 * the parts that the page puts around the slots of a template, which it marks with `data-frame`. If it fails, the place says so, and the rest
 * of the page goes on. What Vue could still draw stays below the text, since a click that fails does not have to spoil the rest.
 * A component of the plugin can wait for something before it is drawn, with `await` in its `setup`. The place is empty until then.
 * The slot `failed` is for a place that is too small for a text, and is then shown instead of the content. It gets the text as `problem`.
 */
import { computed, onErrorCaptured, shallowRef } from "vue";
import { providePluginName } from "@f1/sdk/vue";

defineSlots<{ default(): unknown; failed?(data: { problem: string }): unknown }>();
const { plugin, title, problem } = defineProps<{
  /** The name of the plugin. Another plugin must get another place. */
  plugin: string;
  /** What people call it. */
  title: string;
  /** What is already known to be wrong. */
  problem?: string;
}>();

const emit = defineEmits<{
  problem: [text: string];
  /** All of it is there, also what had to wait. */
  drawn: [];
}>();
providePluginName(plugin);

const thrown = shallowRef<string>();
const text = computed(() => problem ?? thrown.value);

onErrorCaptured((error) => {
  thrown.value = error instanceof Error ? error.message : String(error);
  // For whoever makes the plugin, with where it happened.
  console.error(`${title}:`, error);
  emit("problem", thrown.value);
  return false;
});
</script>

<template>
  <slot v-if="text !== undefined && $slots.failed" name="failed" :problem="text" />
  <template v-else>
    <div v-if="text !== undefined" class="failed" data-frame role="alert">
      <strong>{{ title }} does not work as it should</strong>
      <p>{{ text }}</p>
    </div>
    <div class="place" data-frame :data-plugin="plugin"><Suspense @resolve="emit('drawn')"><slot /></Suspense></div>
  </template>
</template>

<style scoped>
/* It makes no difference to where anything is. */
.place {
  display: contents;
}

.failed {
  border: 1px solid var(--f1-bad);
  border-radius: var(--f1-radius);
  margin: calc(var(--f1-step) * 4);
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 4);
}

p {
  margin: var(--f1-step) 0 0;
  overflow-wrap: anywhere;
}
</style>

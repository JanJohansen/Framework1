<script setup lang="ts">
/**
 * An icon in the top bar that opens a small window below it. The browser closes the window with Escape and with a click outside it, and
 * its content can do so with `close`. The content exists only while the window is open.
 */
import { ref, useId, useTemplateRef } from "vue";

const { title } = defineProps<{ title: string }>();
defineSlots<{ icon(): unknown; default(data: { close: () => void }): unknown }>();

const id = useId();
const place = useTemplateRef("place");
const isOpen = ref(false);
const close = () => place.value?.hidePopover();
</script>

<template>
  <span class="tool">
    <button type="button" class="quiet" :popovertarget="id" :title="title" :aria-label="title"><slot name="icon" /></button>
    <div :id="id" ref="place" popover class="window" role="dialog" :aria-label="title" @toggle="isOpen = ($event as ToggleEvent).newState === 'open'">
      <slot v-if="isOpen" :close="close" />
    </div>
  </span>
</template>

<style scoped>
button {
  align-items: center;
  color: var(--f1-quiet);
  display: flex;
  justify-content: center;
  min-width: max(2.2rem, var(--f1-control));
  padding: 0;
}

button:hover {
  color: var(--f1-text);
}

/* What lies on top of the view has the colour of the frame, to stand out from it. */
.window {
  background: var(--f1-raised);
  border: 1px solid var(--f1-border);
  border-radius: var(--f1-card-radius);
  box-shadow: var(--f1-shadow-menu);
  box-sizing: border-box;
  color: var(--f1-text);
  inset: 3.1rem 0.6rem auto auto;
  margin: 0;
  max-height: 70dvh;
  max-width: calc(100vw - 1.2rem);
  min-width: 11rem;
  overflow: auto;
  padding: calc(var(--f1-step) * 3);
  position: fixed;
}
</style>

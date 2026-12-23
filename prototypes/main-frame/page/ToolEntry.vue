<script setup lang="ts">
// One icon that is always in the top bar, whichever view is open. It opens a small window with the content of the plugin.
import { ref, useId } from "vue";
defineProps<{ plugin: string; title: string }>();
const id = useId();
const place = ref<HTMLElement>();
const isOpen = ref(false);
const close = () => place.value?.hidePopover();
</script>

<template>
  <span class="tool" :data-plugin="plugin">
    <button class="quiet" :popovertarget="id" :title="title" :aria-label="title"><slot name="icon">{{ title[0] }}</slot></button>
    <div :id="id" ref="place" popover class="window" :aria-label="title" @toggle="isOpen = ($event as ToggleEvent).newState === 'open'">
      <slot v-if="isOpen" :close="close" />
    </div>
  </span>
</template>

<style scoped>
.tool > button { align-items: center; color: var(--f1-quiet); display: inline-flex; padding: 0.2rem 0.45rem; }
.tool > button:hover { color: var(--f1-text); }
.window { background: var(--f1-window, var(--f1-surface)); border: 1px solid var(--f1-border); border-radius: 0.75rem; box-shadow: 0 8px 28px #0008; box-sizing: border-box; color: var(--f1-text); inset: 3.1rem 0.6rem auto auto; margin: 0; max-height: 70dvh; overflow: auto; padding: 0.75rem; position: fixed; width: min(24rem, calc(100vw - 1.2rem)); }
</style>

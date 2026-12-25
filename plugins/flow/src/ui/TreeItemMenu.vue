<script setup lang="ts">
/** What can be done to a flow or a heading in the tree, behind a small button. */
import { useTemplateRef } from "vue";
import { useClosingMenu } from "@f1/sdk/vue";

const { isHeading } = defineProps<{ name: string; isHeading: boolean; canGoUp: boolean; canGoDown: boolean }>();
const emit = defineEmits<{ step: [step: "up" | "down"]; begin: [action: "rename" | "remove" | "flow" | "heading"] }>();
const menu = useTemplateRef<HTMLDetailsElement>("menu");
useClosingMenu(menu);
function run(what: () => void) {
  menu.value!.open = false;
  what();
}
</script>

<template>
  <details ref="menu" @dragstart.prevent.stop>
    <summary :aria-label="`More for ${name}`" title="More"><span aria-hidden="true">⋯</span></summary>
    <div class="menu">
      <template v-if="isHeading">
        <button type="button" class="quiet" @click="run(() => emit('begin', 'flow'))">New flow in it</button>
        <button type="button" class="quiet" @click="run(() => emit('begin', 'heading'))">New heading in it</button>
      </template>
      <button type="button" class="quiet" @click="run(() => emit('begin', 'rename'))">Rename</button>
      <button type="button" class="quiet" :disabled="!canGoUp" @click="run(() => emit('step', 'up'))">Move up</button>
      <button type="button" class="quiet" :disabled="!canGoDown" @click="run(() => emit('step', 'down'))">Move down</button>
      <button type="button" class="quiet" :title="isHeading ? 'What is in it stays' : undefined" @click="run(() => emit('begin', 'remove'))">{{ isHeading ? "Remove the heading" : "Remove …" }}</button>
    </div>
  </details>
</template>

<style scoped>
details {
  flex: none;
}

summary {
  align-items: center;
  border-radius: var(--f1-radius);
  color: var(--f1-quiet);
  cursor: pointer;
  display: flex;
  height: var(--f1-control);
  justify-content: center;
  list-style: none;
  width: var(--f1-control);
}

summary::-webkit-details-marker {
  display: none;
}

summary:hover,
[open] > summary {
  background: var(--f1-raised);
  color: var(--f1-text);
}

.menu {
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: 0.6rem;
  box-shadow: 0 0.6rem 1.6rem rgb(0 0 0 / 0.3);
  display: grid;
  min-width: 11rem;
  padding: 0.3rem;
  position: absolute;
  right: 0;
  top: 100%;
  z-index: 2;
}

.menu button {
  text-align: left;
}
</style>

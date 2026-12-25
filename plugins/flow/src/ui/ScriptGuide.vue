<script setup lang="ts">
/** How a script is written, with an example for each of its own ports that can be put in the code. */
import { computed } from "vue";
import type { Settings } from "../types/node-types.ts";
import { examplesFor } from "./script-help.ts";

const { settings } = defineProps<{ settings: Settings; disabled: boolean }>();
const emit = defineEmits<{ insert: [code: string] }>();
const examples = computed(() => examplesFor(settings));
</script>

<template>
  <details class="guide">
    <summary>How to write a script</summary>
    <p>The code is TypeScript, with two functions that F1 runs:</p>
    <ul>
      <li><code>setup</code> runs when the flow starts. Say in it what happens when an input changes or a call is made.</li>
      <li><code>cleanup</code> runs when the flow stops, is deployed again or is disabled, but not when F1 itself stops. It has one second. Timers end by themselves.</li>
    </ul>
    <p>Read an input with <code>inputs.name.value</code>. It is <code>undefined</code> until something has set it, so <code>inputs.name.value ?? 5</code> gives 5 until then.</p>
    <p>Values that several functions use go at the top, outside of both. They begin again when the flow does, but outputs keep their values.</p>
    <p>Insert puts an example where you were last in the code.</p>
    <ul class="examples">
      <li v-for="{ title, code } in examples" :key="title">
        <span>{{ title }}</span>
        <button type="button" class="quiet" :disabled="disabled" :aria-label="`Insert: ${title}`" @click="emit('insert', code)">Insert</button>
        <pre>{{ code }}</pre>
      </li>
    </ul>
  </details>
</template>

<style scoped>
.guide {
  font-size: 0.85rem;
}

summary {
  color: var(--f1-accent);
  cursor: pointer;
  line-height: var(--f1-control);
}

p,
ul {
  margin: 0 0 0.5rem;
}

ul {
  display: grid;
  gap: 0.3rem;
  padding-left: 1.1rem;
}

.examples {
  gap: 0.6rem;
  grid-template-columns: minmax(0, 1fr);
  list-style: none;
  padding: 0;
}

.examples li {
  align-items: center;
  display: grid;
  gap: 0 0.5rem;
  grid-template-columns: minmax(0, 1fr) auto;
}

.examples span {
  overflow-wrap: anywhere;
}

.examples button {
  color: var(--f1-accent);
}

pre {
  background: var(--f1-card);
  border-radius: var(--f1-radius);
  font: 0.78rem/1.5 ui-monospace, Consolas, monospace;
  grid-column: 1 / -1;
  margin: 0;
  overflow: auto;
  padding: 0.4rem 0.6rem;
}

code {
  font: 0.95em ui-monospace, Consolas, monospace;
}
</style>

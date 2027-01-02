<script setup lang="ts">
/** How a script is written, in the terms of developers, with snippets for its own ports that can be inserted in the code. */
import { computed } from "vue";
import type { Settings } from "../types/block-types.ts";
import { examplesFor } from "./script-help.ts";

const { settings } = defineProps<{ settings: Settings; disabled: boolean }>();
const emit = defineEmits<{ insert: [code: string] }>();
const examples = computed(() => examplesFor(settings));
</script>

<template>
  <details class="guide card">
    <summary>How to write a script</summary>
    <p>A script is TypeScript with two lifecycle hooks:</p>
    <ul>
      <li><code>setup</code> runs when the flow starts. Register handlers for inputs and calls in it, and initialize timers and outputs. It can be async.</li>
      <li><code>cleanup</code> is optional. It runs when the flow is stopped, deployed again or disabled, but not when F1 itself shuts down. Timeout: 1 second. Timers are cleared automatically.</li>
    </ul>
    <p>Script-local values are declared at the top level, outside the hooks. They are reinitialized each time the flow starts, while output values persist.</p>
    <p><code>inputs.name.value</code> is <code>undefined</code> until the input has been set. Use a default, such as <code>inputs.name.value ?? 5</code>.</p>
    <p><code>f1</code> reads any object as plugins do: <code>f1.get</code> once, <code>f1.subscribe</code> for as long as the flow runs, and <code>f1.describe</code> for the names and units of its ports. <code>notifications</code> shows notifications. Objects are read-only: use outputs to control something, so that the flow graph shows it.</p>
    <p>Insert adds the snippet at the cursor.</p>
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
  font-size: var(--f1-text-normal);
  padding: var(--f1-step) calc(var(--f1-step) * 3);
}

summary {
  color: var(--f1-accent);
  cursor: pointer;
  line-height: var(--f1-control);
}

p,
ul {
  margin: 0 0 calc(var(--f1-step) * 2);
}

ul {
  display: grid;
  gap: var(--f1-step);
  padding-left: calc(var(--f1-step) * 4.5);
}

.examples {
  gap: calc(var(--f1-step) * 2.5);
  grid-template-columns: minmax(0, 1fr);
  list-style: none;
  padding: 0;
}

.examples li {
  align-items: center;
  display: grid;
  gap: 0 calc(var(--f1-step) * 2);
  grid-template-columns: minmax(0, 1fr) auto;
}

.examples span {
  overflow-wrap: anywhere;
}

.examples button {
  color: var(--f1-accent);
}

pre {
  background: var(--f1-surface);
  border-radius: var(--f1-radius);
  font: var(--f1-text-small)/1.5 var(--f1-code-font);
  grid-column: 1 / -1;
  margin: 0;
  overflow: auto;
  padding: calc(var(--f1-step) * 1.5) calc(var(--f1-step) * 2.5);
}

code {
  font: 0.95em var(--f1-code-font);
}
</style>

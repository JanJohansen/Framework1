<script setup lang="ts">
/** What a script writes with `log`, from when it was selected. */
import { ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import PanelSection from "./PanelSection.vue";

const { address } = defineProps<{ address: string }>();
/** How many lines are kept. */
const most = 200;
const lines = ref<{ key: number; time: string; text: string }[]>([]);
let last = 0;
useF1()
  .subscribe(address)
  .onEvent(({ data, ts }) => {
    lines.value = [{ key: ++last, time: new Date(ts).toLocaleTimeString(undefined, { hour12: false }), text: String(data) }, ...lines.value].slice(0, most);
  });
</script>

<template>
  <PanelSection title="Log">
    <p v-if="lines.length === 0">What the script writes with <code>log(…)</code> comes here, for as long as it is selected.</p>
    <ol v-else>
      <li v-for="{ key, time, text } in lines" :key="key"><time>{{ time }}</time> {{ text }}</li>
    </ol>
  </PanelSection>
</template>

<style scoped>
p {
  color: var(--f1-quiet);
  font-size: 0.8rem;
  margin: 0;
}

ol {
  background: var(--f1-surface);
  border-radius: var(--f1-radius);
  font: 0.78rem/1.5 ui-monospace, Consolas, monospace;
  list-style: none;
  margin: 0;
  max-height: var(--log-height, 16rem);
  overflow: auto;
  padding: 0.5rem;
}

li {
  overflow-wrap: anywhere;
}

time {
  color: var(--f1-quiet);
}
</style>

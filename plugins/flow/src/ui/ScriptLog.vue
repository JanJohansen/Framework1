<script setup lang="ts">
/** What a script writes with `log`, from when it was selected. */
import { ref } from "vue";
import { clockText } from "@f1/sdk";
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
    lines.value = [{ key: ++last, time: clockText(ts), text: String(data) }, ...lines.value].slice(0, most);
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
  font-size: var(--f1-text-small);
  margin: 0;
}

ol {
  background: var(--f1-surface);
  border-radius: var(--f1-radius);
  font: var(--f1-text-small)/1.5 var(--f1-code-font);
  list-style: none;
  margin: 0;
  max-height: var(--log-height, 16rem);
  overflow: auto;
  padding: calc(var(--f1-step) * 2);
}

li {
  overflow-wrap: anywhere;
}

time {
  color: var(--f1-quiet);
}
</style>
